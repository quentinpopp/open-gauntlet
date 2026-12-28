import heapq


class Scheduler:
    def __init__(self):
        self.tasks = {}  # id -> (deadline, priority)
        self.heap = []   # (deadline, -priority, id), may contain stale entries

    def _put(self, task_id, deadline, priority):
        self.tasks[task_id] = (deadline, priority)
        heapq.heappush(self.heap, (deadline, -priority, task_id))

    def _top(self):
        # Lazy deletion: drop entries that no longer match their task
        while self.heap:
            deadline, negative, task_id = self.heap[0]
            if self.tasks.get(task_id) == (deadline, -negative):
                return self.heap[0]
            heapq.heappop(self.heap)
        return None

    def schedule(self, task_id, deadline):
        self.schedule_with_priority(task_id, deadline, 0)

    def schedule_with_priority(self, task_id, deadline, priority):
        if task_id in self.tasks:
            raise RuntimeError("already queued")
        self._put(task_id, deadline, priority)

    def reschedule(self, task_id, new_deadline):
        if task_id not in self.tasks:
            raise RuntimeError("not queued")
        self._put(task_id, new_deadline, self.tasks[task_id][1])

    def cancel(self, task_id):
        if task_id not in self.tasks:
            raise RuntimeError("not queued")
        del self.tasks[task_id]

    def process_due(self, now):
        result = []
        while (top := self._top()) and top[0] <= now:
            heapq.heappop(self.heap)
            del self.tasks[top[2]]
            result.append(top[2])
        return result

    def pending_count(self):
        return len(self.tasks)

    def peek_next(self):
        top = self._top()
        return (top[2], top[0]) if top else None

    def tasks_due_by(self, now):
        return sum(1 for deadline, _ in self.tasks.values() if deadline <= now)
