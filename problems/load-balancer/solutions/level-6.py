import functools
import threading
import heapq
import copy


def locked(method):
    @functools.wraps(method)
    def wrapper(self, *args, **kwargs):
        with self.lock:
            return method(self, *args, **kwargs)
    return wrapper


class LoadBalancer:
    def __init__(self):
        self.lock = threading.RLock()
        self.servers = {}  # id -> {"capacity", "current_load", "total_handled"}
        self.active = {}   # request id -> (server id, expiry or None)
        self.now = 0
        self.snapshots = {}
        self.heap = []     # (load, server id), may contain stale entries

    @locked
    def add_server(self, server_id, capacity):
        if server_id in self.servers:
            raise RuntimeError("server exists")
        self.servers[server_id] = {"capacity": capacity, "current_load": 0, "total_handled": 0}
        heapq.heappush(self.heap, (0, server_id))

    @locked
    def remove_server(self, server_id):
        if server_id not in self.servers:
            raise RuntimeError("unknown server")
        del self.servers[server_id]
        self.active = {r: v for r, v in self.active.items() if v[0] != server_id}

    def _pick(self):
        while self.heap:
            load, server_id = self.heap[0]
            server = self.servers.get(server_id)
            if server and server["current_load"] == load and load < server["capacity"]:
                return server_id
            heapq.heappop(self.heap)
        return None

    def _change_load(self, server_id, delta):
        server = self.servers[server_id]
        server["current_load"] += delta
        heapq.heappush(self.heap, (server["current_load"], server_id))

    @locked
    def route(self, request_id, ttl=None):
        if request_id in self.active:
            raise RuntimeError("already active")
        server_id = self._pick()
        if server_id is None:
            return None
        self._change_load(server_id, 1)
        self.servers[server_id]["total_handled"] += 1
        self.active[request_id] = (server_id, None if ttl is None else self.now + ttl)
        return server_id

    @locked
    def complete(self, request_id):
        if request_id not in self.active:
            raise RuntimeError("not active")
        server_id, _ = self.active.pop(request_id)
        self._change_load(server_id, -1)

    @locked
    def stats(self, server_id):
        if server_id not in self.servers:
            raise RuntimeError("unknown server")
        return dict(self.servers[server_id])

    @locked
    def top_servers(self, n):
        return heapq.nsmallest(n, self.servers, key=lambda i: (-self.servers[i]["total_handled"], i))

    def _advance(self, timestamp):
        self.now = max(self.now, timestamp)
        for request_id in [r for r, (_, end) in self.active.items() if end is not None and end <= self.now]:
            self.complete(request_id)

    @locked
    def route_at(self, timestamp, request_id, ttl=None):
        self._advance(timestamp)
        return self.route(request_id, ttl)

    @locked
    def complete_at(self, timestamp, request_id):
        self._advance(timestamp)
        self.complete(request_id)

    @locked
    def stats_at(self, timestamp, server_id):
        self._advance(timestamp)
        return self.stats(server_id)

    @locked
    def top_servers_at(self, timestamp, n):
        self._advance(timestamp)
        return self.top_servers(n)

    @locked
    def snapshot(self, timestamp):
        self._advance(timestamp)
        snapshot_id = f"snap_{len(self.snapshots) + 1}"
        self.snapshots[snapshot_id] = copy.deepcopy((self.servers, self.active, self.now))
        return snapshot_id

    @locked
    def restore(self, snapshot_id):
        if snapshot_id not in self.snapshots:
            raise RuntimeError("unknown snapshot")
        self.servers, self.active, self.now = copy.deepcopy(self.snapshots[snapshot_id])
        self.heap = [(s["current_load"], i) for i, s in self.servers.items()]
        heapq.heapify(self.heap)
