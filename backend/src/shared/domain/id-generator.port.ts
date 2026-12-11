export interface IdGeneratorPort {
  newId(): string;
  newReference(now: Date): string;
}
