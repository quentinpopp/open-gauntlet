interface Entry {
    value: string;
}

class InMemoryDatabase {
    private data = new Map<string, Map<string, Entry>>();

    private put(key: string, field: string, entry: Entry) {
        const fields = this.data.get(key) ?? new Map<string, Entry>();
        fields.set(field, entry);
        this.data.set(key, fields);
    }

    set(key: string, field: string, value: string): void {
        this.put(key, field, { value });
    }

    get(key: string, field: string): string | null {
        return this.data.get(key)?.get(field)?.value ?? null;
    }

    delete(key: string, field: string): boolean {
        return this.data.get(key)?.delete(field) ?? false;
    }

    private format(key: string, prefix: string): string {
        return [...(this.data.get(key) ?? [])]
            .filter(([field]) => field.startsWith(prefix))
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
}
