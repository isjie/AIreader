export interface MetadataDialogProps {
  currentBookName: string;
  currentBookAuthor: string;
  handleMetadataDialog: (isShow: boolean) => void;
  handleApplyMetadata: (metadata: MetadataResult) => void;
}

export interface MetadataResult {
  name?: string;
  author?: string;
  publisher?: string;
  description?: string;
  publishedDate?: string;
  cover?: string;
  published?: string;
  identifier?: string;
  language?: string;
  isbn?: string;
  layout?: string;
}

export interface CloudBookItem {
  key: string;
  name: string;
  author: string;
  publisher?: string;
  description?: string;
  cover?: string;
  isbn?: string;
  rating_source?: string;
  rating?: number;
  rating_count?: number;
  categories?: string;
  pub_date?: string;
  language?: string;
  pages?: number;
}

export type BookResultItem = CloudBookItem;
