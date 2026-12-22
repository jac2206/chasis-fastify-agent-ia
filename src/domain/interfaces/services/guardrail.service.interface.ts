export interface GuardrailService {
  assessInput(text: string, modelProvider: string): Promise<boolean>;
  assessOutput(text: string, modelProvider: string): Promise<boolean>;
}
