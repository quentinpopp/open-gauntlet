class CloudStorage {
    private files = new Map<string, number>(); // name -> size
    private owners = new Map<string, string>(); // name -> userId
    private capacity = new Map<string, number>(); // userId -> capacity

    private filesOf(userId: string): string[] {
        return [...this.owners].filter(([, owner]) => owner === userId).map(([name]) => name);
    }

    private used(userId: string): number {
        return this.filesOf(userId).reduce((sum, name) => sum + this.files.get(name)!, 0);
    }

    private remaining(userId: string): number {
        return this.capacity.get(userId)! - this.used(userId);
    }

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

    addUser(userId: string, limit: number): boolean {
        if (this.capacity.has(userId)) return false;
        this.capacity.set(userId, limit);
        return true;
    }

    addFileBy(userId: string, name: string, size: number): number | null {
        if (!this.capacity.has(userId) || this.files.has(name) || size > this.remaining(userId)) return null;
        this.files.set(name, size);
        this.owners.set(name, userId);
        return this.remaining(userId);
    }

    updateCapacity(userId: string, newCapacity: number): number | null {
        if (!this.capacity.has(userId)) return null;
        // Evict the largest file first, ties broken by reverse-lexicographic name
        while (this.used(userId) > newCapacity) {
            const [victim] = this.filesOf(userId)
                .sort((a, b) => this.files.get(b)! - this.files.get(a)! || (a < b ? 1 : -1));
            this.files.delete(victim);
            this.owners.delete(victim);
        }
        this.capacity.set(userId, newCapacity);
        return this.remaining(userId);
    }

    compressFile(userId: string, name: string): number | null {
        if (this.owners.get(name) !== userId || name.endsWith(".compressed")) return null;
        const size = this.files.get(name)!;
        this.files.delete(name);
        this.owners.delete(name);
        this.files.set(`${name}.compressed`, Math.floor(size / 2));
        this.owners.set(`${name}.compressed`, userId);
        return this.remaining(userId);
    }

    decompressFile(userId: string, name: string): number | null {
        if (this.owners.get(name) !== userId || !name.endsWith(".compressed")) return null;
        const original = name.slice(0, -".compressed".length);
        const size = this.files.get(name)!; // decompressing needs this much extra space
        if (this.files.has(original) || size > this.remaining(userId)) return null;
        this.files.delete(name);
        this.owners.delete(name);
        this.files.set(original, size * 2);
        this.owners.set(original, userId);
        return this.remaining(userId);
    }
}
