interface Entry {
    value: string;
    expiry: number | null; // null means the field never expires
}

function isAlive(entry: Entry, timestamp: number | null): boolean {
    return entry.expiry === null || timestamp === null || timestamp < entry.expiry;
}

interface Saved {
    key: string;
    field: string;
    value: string;
    remainingTtl: number | null;
}

class InMemoryDatabase {
    private data = new Map<string, Map<string, Entry>>();
    private backups: { timestamp: number; entries: Saved[] }[] = [];

    private put(key: string, field: string, entry: Entry) {
        const fields = this.data.get(key) ?? new Map<string, Entry>();
        fields.set(field, entry);
        this.data.set(key, fields);
    }

    set(key: string, field: string, value: string): void {
        this.put(key, field, { value, expiry: null });
    }

    get(key: string, field: string): string | null {
        return this.data.get(key)?.get(field)?.value ?? null;
    }

    delete(key: string, field: string): boolean {
        return this.data.get(key)?.delete(field) ?? false;
    }

    private format(key: string, prefix: string, timestamp: number | null = null): string {
        return [...(this.data.get(key) ?? [])]
            .filter(([field, entry]) => field.startsWith(prefix) && isAlive(entry, timestamp))
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([field, entry]) => `${field}(${entry.value})`)
            .join(", ");
    }

    scan(key: string): string {
        return this.format(key, "");
    }

    scanByPrefix(key: string, prefix: string): string {
        return this.format(key, prefix);
    }

    setAt(key: string, field: string, value: string, timestamp: number): void {
        this.put(key, field, { value, expiry: null });
    }

    setAtWithTtl(key: string, field: string, value: string, timestamp: number, ttl: number): void {
        this.put(key, field, { value, expiry: timestamp + ttl });
    }

    getAt(key: string, field: string, timestamp: number): string | null {
        const entry = this.data.get(key)?.get(field);
        return entry && isAlive(entry, timestamp) ? entry.value : null;
    }

    deleteAt(key: string, field: string, timestamp: number): boolean {
        return this.getAt(key, field, timestamp) !== null && this.delete(key, field);
    }

    scanAt(key: string, timestamp: number): string {
        return this.format(key, "", timestamp);
    }

    scanByPrefixAt(key: string, prefix: string, timestamp: number): string {
        return this.format(key, prefix, timestamp);
    }

    // Stores the remaining TTL, so that restore can restart the clock
    backup(timestamp: number): number {
        const entries: Saved[] = [];
        for (const [key, fields] of this.data) {
            for (const [field, entry] of fields) {
                if (!isAlive(entry, timestamp)) continue;
                const remainingTtl = entry.expiry === null ? null : entry.expiry - timestamp;
                entries.push({ key, field, value: entry.value, remainingTtl });
            }
        }
        this.backups.push({ timestamp, entries });
        return new Set(entries.map((e) => e.key)).size;
    }

    restore(timestamp: number, timestampToRestore: number): void {
        const backup = this.backups.filter((b) => b.timestamp <= timestampToRestore).at(-1);
        if (!backup) return;
        this.data.clear();
        for (const { key, field, value, remainingTtl } of backup.entries) {
            this.put(key, field, { value, expiry: remainingTtl === null ? null : timestamp + remainingTtl });
        }
    }
}
