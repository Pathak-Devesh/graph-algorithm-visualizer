# dsa/astar_heap.py
"""
Dedicated Min Heap implementation for the A* algorithm.

Stores (f, g, h, node_id) values and maintains ordering
based on f (priority value).
"""


class AStarHeapNode:
    def __init__(self, f, g, h, node_id):
        self.f = f
        self.g = g
        self.h = h
        self.node_id = node_id

    def to_dict(self):
        return {
            "key": self.f,
            "f": self.f,
            "g": self.g,
            "h": self.h,
            "data": self.node_id
        }


class AStarMinHeap:
    def __init__(self):
        self.heap = []
        self.size = 0

    # Index helpers
    def _parent(self, i): return (i - 1) // 2
    def _left(self, i): return 2 * i + 1
    def _right(self, i): return 2 * i + 2

    def _swap(self, i, j):
        self.heap[i], self.heap[j] = self.heap[j], self.heap[i]

    # Core heap operations
    def _heapify_up(self, idx):
        cur = idx
        while cur > 0:
            parent = self._parent(cur)
            if self.heap[cur].f < self.heap[parent].f:
                self._swap(cur, parent)
                cur = parent
            else:
                break

    def _heapify_down(self, idx):
        cur = idx
        while self._left(cur) < self.size:
            smallest = self._left(cur)
            right_index = self._right(cur)

            if right_index < self.size and self.heap[right_index].f < self.heap[smallest].f:
                smallest = right_index

            if self.heap[cur].f > self.heap[smallest].f:
                self._swap(cur, smallest)
                cur = smallest
            else:
                break

    def insert(self, f, g, h, node_id):
        self.heap.append(AStarHeapNode(f, g, h, node_id))
        self.size += 1
        self._heapify_up(self.size - 1)

    def extract_min(self):
        if self.size == 0:
            return None

        min_node = self.heap[0]
        self.heap[0] = self.heap[self.size - 1]
        self.heap.pop()
        self.size -= 1

        if self.size > 0:
            self._heapify_down(0)

        return min_node

    def is_empty(self):
        return self.size == 0

    def get_array(self):
        return [node.to_dict() for node in self.heap]