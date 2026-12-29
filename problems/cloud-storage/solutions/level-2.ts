class CloudStorage {
    private files = new Map<string, number>(); // name -> size
    addFile(name: string, size: number): boolean {
        if (this.files.has(name)) return false;
        this.files.set(name, size);
        return true;
    }

    getFileSize(name: string): number | null {
        return this.files.get(name) ?? null;
    }

    copyFile(nameFrom: string, nameTo: string): boolean {
        const size = this.files.get(nameFrom);
        if (size === undefined) return false;
        this.files.set(nameTo, size);
        return true;
    }

    findFile(prefix: string, suffix: string): string[] {
        return [...this.files.keys()]
            .filter((name) => name.startsWith(prefix) && name.endsWith(suffix))
            .sort((a, b) => this.files.get(b)! - this.files.get(a)! || (a < b ? -1 : 1))
            .slice(0, 10);
    }
}
