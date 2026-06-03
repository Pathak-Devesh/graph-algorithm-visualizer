"""
Manual queue and stack implementations using dynamic arrays.
Includes BFS and DFS graph traversal algorithms with step-by-step
execution tracking for visualization or educational tooling.
"""


class ManualQueue:
    def __init__(self):
        self.data = [None] * 50
        self.cap = 50
        self.front = 0
        self.rear = -1
        self.size = 0

    def enqueue(self, item):
        # Resize backing array when capacity is reached
        if self.size == self.cap:
            new_data = [None] * (self.cap * 2)
            for i in range(self.size):
                new_data[i] = self.data[(self.front + i) % self.cap]
            self.data = new_data
            self.front = 0
            self.rear = self.size - 1
            self.cap *= 2
        self.rear = (self.rear + 1) % self.cap
        self.data[self.rear] = item
        self.size += 1

    def dequeue(self):
        if self.size == 0:
            return None
        item = self.data[self.front]
        self.front = (self.front + 1) % self.cap
        self.size -= 1
        return item

    def is_empty(self):
        return self.size == 0


class ManualStack:
    def __init__(self):
        self.data = [None] * 50
        self.cap = 50
        self.top = -1

    def push(self, item):
        # Resize backing array when capacity is reached
        if self.top == self.cap - 1:
            new_data = [None] * (self.cap * 2)
            for i in range(self.cap):
                new_data[i] = self.data[i]
            self.data = new_data
            self.cap *= 2
        self.top += 1
        self.data[self.top] = item

    def pop(self):
        if self.top == -1:
            return None
        item = self.data[self.top]
        self.top -= 1
        return item

    def is_empty(self):
        return self.top == -1


def bfs_with_steps(graph, start):
    verts = graph.get_all_ids()
    visited_flags = []
    for v in verts:
        visited_flags.append([v, False])

    def is_vis(vertex_id):
        for entry in visited_flags:
            if entry[0] == vertex_id:
                return entry[1]
        return False

    def mark(vertex_id):
        for entry in visited_flags:
            if entry[0] == vertex_id:
                entry[1] = True
                return

    steps = []
    order = []
    queue = ManualQueue()
    queue.enqueue(start)
    mark(start)
    steps.append({"type": "bfs_start", "vertex": start})

    level = 0
    while not queue.is_empty():
        # Process all vertices at the current BFS level
        level_size = queue.size
        current_level = []
        for _ in range(level_size):
            cur = queue.dequeue()
            order.append(cur)
            current_level.append(cur)
            v = graph.get_vertex(cur)
            steps.append({
                "type": "bfs_visit",
                "vertex": cur,
                "label": v.label if v else str(cur),
                "level": level
            })
            for nid, w in graph.get_neighbors(cur):
                if not is_vis(nid):
                    mark(nid)
                    queue.enqueue(nid)
                    neighbor_vertex = graph.get_vertex(nid)
                    steps.append({
                        "type": "bfs_enqueue",
                        "from": cur,
                        "to": nid,
                        "label": neighbor_vertex.label if neighbor_vertex else str(nid),
                        "level": level + 1
                    })
        level += 1

    steps.append({"type": "bfs_done", "order": order})
    return {"traversal_order": order, "steps": steps}


def dfs_with_steps(graph, start):
    verts = graph.get_all_ids()
    visited_flags = []
    for v in verts:
        visited_flags.append([v, False])

    def is_vis(vertex_id):
        for entry in visited_flags:
            if entry[0] == vertex_id:
                return entry[1]
        return False

    def mark(vertex_id):
        for entry in visited_flags:
            if entry[0] == vertex_id:
                entry[1] = True
                return

    steps = []
    order = []
    stack = ManualStack()
    stack.push(start)
    steps.append({"type": "dfs_start", "vertex": start})

    while not stack.is_empty():
        cur = stack.pop()
        if is_vis(cur):
            continue
        mark(cur)
        order.append(cur)
        v = graph.get_vertex(cur)
        steps.append({
            "type": "dfs_visit",
            "vertex": cur,
            "label": v.label if v else str(cur)
        })

        # Push neighbors in reverse order to maintain left-to-right traversal
        neighbors = graph.get_neighbors(cur)
        for i in range(len(neighbors) - 1, -1, -1):
            nid, w = neighbors[i]
            if not is_vis(nid):
                stack.push(nid)
                neighbor_vertex = graph.get_vertex(nid)
                steps.append({
                    "type": "dfs_push",
                    "from": cur,
                    "to": nid,
                    "label": neighbor_vertex.label if neighbor_vertex else str(nid)
                })

    steps.append({"type": "dfs_done", "order": order})
    return {"traversal_order": order, "steps": steps}