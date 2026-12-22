import type { KnowledgeBaseService } from "../../domain/interfaces/services/knowledge-base.service.interface";
import { searchKnowledge } from "../agents/knowledge/knowledge-search";
export class ConfigurableKnowledgeBaseService implements KnowledgeBaseService {
  search(query: string) {
    return searchKnowledge(query);
  }
}
