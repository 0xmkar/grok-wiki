declare module 'wikipedia' {
  export interface SearchResult {
    pageid: number;
    ns: number;
    title: string;
    size: number;
    wordcount: number;
    snippet: string;
    timestamp: string;
  }

  export interface SearchResponse {
    query: {
      search: SearchResult[];
    };
  }

  export interface Page {
    pageid: number;
    title: string;
    fullurl: string;
    summary(): Promise<{ extract: string }>;
    content(): Promise<string>;
    images(): Promise<string[]>;
    references(): Promise<string[]>;
    categories(): Promise<string[]>;
  }

  export interface Wikipedia {
    [x: string]: any;
    search(query: string, options?: { limit?: number }): Promise<{ results: SearchResult[] }>;
    page(title: string): Promise<Page>;
  }

  const wikipedia: Wikipedia;
  export = wikipedia;
}