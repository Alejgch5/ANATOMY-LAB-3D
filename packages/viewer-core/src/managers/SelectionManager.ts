/**
 * Selección individual y múltiple (comparación de estructuras). La primera es la
 * principal; las demás se comparan con ella.
 */
export class SelectionManager {
  private ids: string[] = [];

  constructor(
    private readonly onChange: (ids: readonly string[]) => void,
    readonly maxSelection = 4,
  ) {}

  get selection(): readonly string[] {
    return this.ids;
  }

  get primary(): string | null {
    return this.ids[0] ?? null;
  }

  has(id: string): boolean {
    return this.ids.includes(id);
  }

  /** ``additive`` (Ctrl o Mayús) añade o quita la estructura de la comparación. */
  select(id: string | null, additive = false): void {
    if (id === null) {
      this.set([]);
    } else if (additive) {
      this.set(
        this.has(id)
          ? this.ids.filter((item) => item !== id)
          : [...this.ids, id].slice(-this.maxSelection),
      );
    } else {
      this.set([id]);
    }
  }

  set(ids: readonly string[]): void {
    const next = [...new Set(ids)].slice(0, this.maxSelection);
    if (next.length === this.ids.length && next.every((id, index) => id === this.ids[index])) {
      return;
    }
    this.ids = next;
    this.onChange(this.ids);
  }

  clear(): void {
    this.set([]);
  }
}
