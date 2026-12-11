import {
  PROVIDER_SEND_TURN_MAX_ATTACHMENTS,
  PROVIDER_SEND_TURN_MAX_FILE_BYTES,
  PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
  type ChatAttachment,
  type EnvironmentId,
} from "@t3tools/contracts";
import {
  ArrowUpIcon,
  ChevronDownIcon,
  FileIcon,
  ImageIcon,
  Loader2Icon,
  PaperclipIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from "react";

import type { ComposerFileAttachment, ComposerImageAttachment } from "../composerDraftStore";
import {
  classifyComposerAttachmentFile,
  composerFileAttachmentMimeType,
  normalizeComposerImageFileMimeType,
} from "../components/chat/composerAttachmentFiles";
import {
  awaitAttachmentUploads,
  getUploadedAttachments,
  releaseDraftAttachment,
  releaseDraftAttachments,
  startAttachmentUpload,
  useAttachmentUploadStore,
} from "../lib/attachmentUploadQueue";
import { prepareImageForAttachment } from "../lib/imageCompression";
import { cn, randomUUID } from "../lib/utils";
import { toastManager } from "../components/ui/toast";
import type { GlasshouseSpace } from "./model";
import { useGlasshouseActions } from "./actions";

type LocalAttachment = ComposerImageAttachment | ComposerFileAttachment;

interface SpaceComposerProps {
  /** All spaces (used for the Space picker on Home). */
  readonly spaces: ReadonlyArray<GlasshouseSpace>;
  /** Fixed space (when embedded inside a Space overview). */
  readonly fixedSpace?: GlasshouseSpace;
  readonly variant?: "floating" | "docked";
  readonly placeholder?: string;
}

export function SpaceComposer({
  spaces,
  fixedSpace,
  variant = "floating",
  placeholder,
}: SpaceComposerProps) {
  const actions = useGlasshouseActions();
  const [selectedSpaceKey, setSelectedSpaceKey] = useState<string>(
    fixedSpace?.key ?? spaces[0]?.key ?? "",
  );
  const [targetMode, setTargetMode] = useState<"lead" | "new">("lead");
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<ReadonlyArray<LocalAttachment>>([]);
  const [sending, setSending] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const uploadsByImageId = useAttachmentUploadStore((s) => s.uploadsByImageId);
  const attachmentsRef = useRef(attachments);

  const activeSpace =
    fixedSpace ?? spaces.find((space) => space.key === selectedSpaceKey) ?? spaces[0] ?? null;
  const activeEnvironmentId = activeSpace?.environmentId ?? null;

  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);

  // Release any un-sent uploaded attachments on unmount.
  useEffect(() => {
    return () => {
      for (const att of attachmentsRef.current) {
        if (att.type === "image" && att.previewUrl.startsWith("blob:")) {
          URL.revokeObjectURL(att.previewUrl);
        }
      }
      releaseDraftAttachments(attachmentsRef.current);
    };
  }, []);

  // Re-upload pending attachments if the user switches target Space to another environment.
  useEffect(() => {
    if (!activeEnvironmentId) return;
    for (const att of attachmentsRef.current) {
      startAttachmentUpload({
        environmentId: activeEnvironmentId,
        image: att,
      });
    }
  }, [activeEnvironmentId]);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  const addFiles = async (rawFiles: FileList | ReadonlyArray<File>) => {
    if (!activeSpace) {
      toastManager.add({
        type: "warning",
        title: "No space selected",
        description: "Add a project first to attach files.",
      });
      return;
    }
    const environmentId: EnvironmentId = activeSpace.environmentId;
    const files = Array.from(rawFiles);
    const remainingSlots = Math.max(
      0,
      PROVIDER_SEND_TURN_MAX_ATTACHMENTS - attachmentsRef.current.length,
    );
    if (remainingSlots === 0) {
      toastManager.add({
        type: "warning",
        title: "Attachment limit reached",
        description: `Up to ${PROVIDER_SEND_TURN_MAX_ATTACHMENTS} attachments per message.`,
      });
      return;
    }

    const nextItems: LocalAttachment[] = [];
    for (const rawFile of files.slice(0, remainingSlots)) {
      const normalized = normalizeComposerImageFileMimeType(rawFile);
      const kind = classifyComposerAttachmentFile(normalized);
      if (kind === "unsupported-image") {
        toastManager.add({
          type: "warning",
          title: "Unsupported image format",
          description: `${rawFile.name} is not a supported image type.`,
        });
        continue;
      }

      if (kind === "image") {
        try {
          const prepared = await prepareImageForAttachment(
            normalized,
            PROVIDER_SEND_TURN_MAX_IMAGE_BYTES,
          );
          if (!prepared.ok) {
            toastManager.add({
              type: "warning",
              title: "Could not prepare image",
              description: `${rawFile.name} (${prepared.reason})`,
            });
            continue;
          }
          const id = randomUUID();
          const previewUrl = URL.createObjectURL(prepared.file);
          const item: ComposerImageAttachment = {
            type: "image",
            id,
            name: prepared.file.name || normalized.name || "image.png",
            mimeType: prepared.file.type || normalized.type || "image/png",
            sizeBytes: prepared.file.size,
            previewUrl,
            file: prepared.file,
          };
          nextItems.push(item);
          startAttachmentUpload({ environmentId, image: item });
        } catch (err) {
          toastManager.add({
            type: "error",
            title: "Could not prepare image",
            description: err instanceof Error ? err.message : rawFile.name,
          });
        }
      } else {
        if (normalized.size > PROVIDER_SEND_TURN_MAX_FILE_BYTES) {
          toastManager.add({
            type: "warning",
            title: "File too large",
            description: `${normalized.name} exceeds the maximum attachment size.`,
          });
          continue;
        }
        const id = randomUUID();
        const item: ComposerFileAttachment = {
          type: "file",
          id,
          name: normalized.name || "attachment",
          mimeType: composerFileAttachmentMimeType(normalized),
          sizeBytes: normalized.size,
          file: normalized,
        };
        nextItems.push(item);
        startAttachmentUpload({ environmentId, image: item });
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems]);
    }
  };

  const removeAttachment = (id: string) => {
    const target = attachments.find((item) => item.id === id);
    if (!target) return;
    if (target.type === "image" && target.previewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(target.previewUrl);
    }
    releaseDraftAttachment(target);
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files);
    if (files.length > 0) {
      event.preventDefault();
      void addFiles(files);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    if (event.dataTransfer.files.length > 0) {
      void addFiles(event.dataTransfer.files);
    }
  };

  const canSend =
    !sending && activeSpace !== null && (text.trim().length > 0 || attachments.length > 0);

  const handleSubmit = async () => {
    if (!canSend || !activeSpace) return;
    setSending(true);
    try {
      let uploadedAttachments: ReadonlyArray<ChatAttachment> = [];
      if (attachments.length > 0) {
        await awaitAttachmentUploads(attachments.map((item) => item.id));
        const ready = getUploadedAttachments({
          environmentId: activeSpace.environmentId,
          images: attachments,
        });
        if (ready === null) {
          toastManager.add({
            type: "error",
            title: "Attachment upload incomplete",
            description: "Remove any failed attachments and try sending again.",
          });
          setSending(false);
          return;
        }
        uploadedAttachments = ready;
      }

      const useLead = targetMode === "lead" && activeSpace.leadThread !== null;
      let ok = false;
      if (useLead && activeSpace.leadThread) {
        ok = await actions.sendReplyToThread(activeSpace.leadThread, text, uploadedAttachments);
      } else {
        const ref = await actions.startNewThreadInSpace(activeSpace, text, uploadedAttachments, {
          openAfterSend: variant === "floating",
          makeLead: activeSpace.leadThread === null,
        });
        ok = ref !== null;
      }

      if (ok) {
        for (const att of attachments) {
          if (att.type === "image" && att.previewUrl.startsWith("blob:")) {
            URL.revokeObjectURL(att.previewUrl);
          }
        }
        setText("");
        setAttachments([]);
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void handleSubmit();
    }
  };

  const resolvedPlaceholder =
    placeholder ??
    (activeSpace
      ? targetMode === "lead" && activeSpace.leadThread
        ? `Message ${activeSpace.title} lead chat…`
        : `Start a new chat in ${activeSpace.title}…`
      : "Add a project to start working…");

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className={cn(
        "gh-composer-pill relative rounded-2xl transition-all",
        variant === "floating" ? "w-full max-w-[740px] mx-auto" : "w-full",
        dragOver && "ring-2 ring-[var(--gh-accent)]",
      )}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void addFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3.5 pt-3 pb-1">
          {attachments.map((att) => {
            const upload = uploadsByImageId[att.id];
            const isUploading = upload?.status === "uploading";
            const isFailed = upload?.status === "failed";
            return (
              <div
                key={att.id}
                className={cn(
                  "group relative flex items-center gap-2 rounded-lg border px-2 py-1 text-xs",
                  isFailed
                    ? "border-[var(--gh-red)] bg-[var(--gh-red-soft)] text-[var(--gh-red)]"
                    : "border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] text-[var(--gh-ink-secondary)]",
                )}
              >
                {att.type === "image" ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-6 w-6 rounded object-cover"
                  />
                ) : (
                  <FileIcon className="h-3.5 w-3.5 shrink-0 opacity-70" />
                )}
                <span className="max-w-[140px] truncate font-medium">{att.name}</span>
                {isUploading && (
                  <Loader2Icon className="h-3 w-3 animate-spin text-[var(--gh-accent)]" />
                )}
                <button
                  type="button"
                  onClick={() => removeAttachment(att.id)}
                  className="ml-0.5 rounded p-0.5 hover:bg-[var(--gh-hover)]"
                  title="Remove attachment"
                >
                  <XIcon className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="px-3.5 pt-2.5 pb-1.5">
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          disabled={!activeSpace || sending}
          onChange={(e) => {
            setText(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={resolvedPlaceholder}
          className="w-full resize-none bg-transparent text-[13.5px] leading-relaxed text-[var(--gh-ink)] placeholder:text-[var(--gh-ink-faint)] focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-0.5">
        <div className="flex items-center gap-1.5">
          {/* Space selector pill (only when not fixed to a single space) */}
          {!fixedSpace && activeSpace && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setSpaceMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--gh-ink-secondary)] transition-colors hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)]"
              >
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    activeSpace.isRunning
                      ? "bg-[var(--gh-green)] gh-dot-running"
                      : "bg-[var(--gh-ink-faint)]",
                  )}
                />
                <span className="max-w-[140px] truncate">{activeSpace.title}</span>
                <ChevronDownIcon className="h-3 w-3 opacity-60" />
              </button>

              {spaceMenuOpen && (
                <div className="gh-card absolute bottom-full left-0 z-40 mb-1.5 w-56 rounded-xl p-1">
                  <div className="max-h-56 overflow-y-auto gh-scroll">
                    {spaces.map((space) => (
                      <button
                        key={space.key}
                        type="button"
                        onClick={() => {
                          setSelectedSpaceKey(space.key);
                          setSpaceMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors",
                          space.key === activeSpace.key
                            ? "bg-[var(--gh-hover)] font-medium text-[var(--gh-ink)]"
                            : "text-[var(--gh-ink-secondary)] hover:bg-[var(--gh-hover-soft)]",
                        )}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rounded-full",
                              space.isRunning ? "bg-[var(--gh-green)]" : "bg-[var(--gh-ink-faint)]",
                            )}
                          />
                          <span className="truncate">{space.title}</span>
                        </span>
                        {space.runningCount > 0 && (
                          <span className="text-[10px] text-[var(--gh-green)]">
                            {space.runningCount} running
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Lead chat vs New thread toggle */}
          {activeSpace?.leadThread && (
            <div className="flex items-center rounded-lg border border-[var(--gh-border)] bg-[var(--gh-surface-subtle)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setTargetMode("lead")}
                className={cn(
                  "rounded-md px-2 py-0.5 font-medium transition-colors",
                  targetMode === "lead"
                    ? "bg-[var(--gh-surface)] text-[var(--gh-ink)] shadow-2xs"
                    : "text-[var(--gh-ink-muted)] hover:text-[var(--gh-ink)]",
                )}
              >
                Lead chat
              </button>
              <button
                type="button"
                onClick={() => setTargetMode("new")}
                className={cn(
                  "rounded-md px-2 py-0.5 font-medium transition-colors",
                  targetMode === "new"
                    ? "bg-[var(--gh-surface)] text-[var(--gh-ink)] shadow-2xs"
                    : "text-[var(--gh-ink-muted)] hover:text-[var(--gh-ink)]",
                )}
              >
                New thread
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={!activeSpace || sending}
            title="Attach image or file"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--gh-ink-muted)] transition-colors hover:bg-[var(--gh-hover-soft)] hover:text-[var(--gh-ink)] disabled:opacity-40"
          >
            <PaperclipIcon className="h-3.5 w-3.5" />
          </button>

          {attachments.length > 0 && (
            <span className="flex items-center gap-1 text-[11px] text-[var(--gh-ink-muted)]">
              <ImageIcon className="h-3 w-3" />
              {attachments.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden text-[11px] text-[var(--gh-ink-faint)] sm:inline">
            {dragOver ? "Drop to attach" : "Enter to send"}
          </span>
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!canSend}
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-full transition-all",
              canSend
                ? "bg-[var(--gh-ink)] text-[var(--gh-canvas)] hover:opacity-90"
                : "bg-[var(--gh-hover)] text-[var(--gh-ink-faint)] cursor-not-allowed",
            )}
            title="Send message"
          >
            {sending ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : targetMode === "new" && activeSpace?.leadThread ? (
              <SparklesIcon className="h-3.5 w-3.5" />
            ) : (
              <ArrowUpIcon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
