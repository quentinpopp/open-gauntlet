class Scheduler:
    def __init__(self):
        self.tasks = {}  # id -> deadline

    def schedule(self, task_id, deadline):
        if task_id in self.tasks:
            raise RuntimeError("already queued")
        self.tasks[task_id] = deadline

    def process_due(self, now):
        due = sorted((d, i) for i, d in self.tasks.items() if d <= now)
        for _, task_id in due:
            del self.tasks[task_id]
        return [task_id for _, task_id in due]

    def pending_count(self):
        return len(self.tasks)
