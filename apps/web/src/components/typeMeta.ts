import type { ContentType } from "@recall/shared";
import { ArticleIcon, GlobeIcon, HighlightIcon, NoteIcon, RepoIcon, VideoIcon } from "./icons";

export const TYPE_META: Record<ContentType, { label: string; plural: string; Icon: typeof GlobeIcon }> = {
  website: { label: "Website", plural: "Websites", Icon: GlobeIcon },
  article: { label: "Article", plural: "Articles", Icon: ArticleIcon },
  video: { label: "Video", plural: "Videos", Icon: VideoIcon },
  repository: { label: "Repository", plural: "Repositories", Icon: RepoIcon },
  note: { label: "Note", plural: "Notes", Icon: NoteIcon },
  selection: { label: "Highlight", plural: "Highlights", Icon: HighlightIcon },
};
