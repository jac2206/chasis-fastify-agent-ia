export interface KnowledgeBaseService {
  search(query: string): Promise<Array<{ text: string; score: number | null }>>;
}
