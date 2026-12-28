class LoadBalancer:
    def __init__(self):
        self.servers = {}  # id -> {"capacity", "current_load", "total_handled"}
        self.active = {}   # request id -> (server id, expiry or None)

    def add_server(self, server_id, capacity):
        if server_id in self.servers:
            raise RuntimeError("server exists")
        self.servers[server_id] = {"capacity": capacity, "current_load": 0, "total_handled": 0}

    def remove_server(self, server_id):
        if server_id not in self.servers:
            raise RuntimeError("unknown server")
        del self.servers[server_id]
        self.active = {r: v for r, v in self.active.items() if v[0] != server_id}

    def _pick(self):
        free = [(s["current_load"], i) for i, s in self.servers.items() if s["current_load"] < s["capacity"]]
        return min(free)[1] if free else None

    def route(self, request_id):
        if request_id in self.active:
            raise RuntimeError("already active")
        server_id = self._pick()
        if server_id is None:
            return None
        self.servers[server_id]["current_load"] += 1
        self.servers[server_id]["total_handled"] += 1
        self.active[request_id] = (server_id, None)
        return server_id

    def complete(self, request_id):
        if request_id not in self.active:
            raise RuntimeError("not active")
        server_id, _ = self.active.pop(request_id)
        self.servers[server_id]["current_load"] -= 1

    def stats(self, server_id):
        if server_id not in self.servers:
            raise RuntimeError("unknown server")
        return dict(self.servers[server_id])

    def top_servers(self, n):
        return sorted(self.servers, key=lambda i: (-self.servers[i]["total_handled"], i))[:n]
