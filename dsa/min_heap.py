"""
Min-heap implementation for key-based priority storage.
Supports insertion, extraction of the minimum element,
and step tracking for heap swaps during reordering.
"""


class HeapNode:
    def __init__(self, key, data=None):
        self.key = key
        self.data = data

    def to_dict(self):
        return {"key": self.key, "data": self.data}


class MinHeap:
    def __init__(self):
        self.heap = []
        self.size = 0

    # Index helper methods
    def _parent(self, i): return (i - 1) // 2
    def _left(self, i): return 2 * i + 1
    def _right(self, i): return 2 * i + 2

    def _swap(self, i, j):
        temp_node = self.heap[i]
        self.heap[i] = self.heap[j]
        self.heap[j] = temp_node

    # Core heap adjustment operations
    def heapify_up(self, idx):
        steps = []
        cur = idx
        while cur > 0:
            parent_index = self._parent(cur)
            if self.heap[cur].key < self.heap[parent_index].key:
                steps.append({"swap": [self.heap[cur].key, self.heap[parent_index].key]})
                self._swap(cur, parent_index)
                cur = parent_index
            else:
                break
        return steps

    def heapify_down(self, idx):
        steps = []
        cur = idx
        while self._left(cur) < self.size:
            smallest_index = self._left(cur)
            right_index = self._right(cur)

            if right_index < self.size and self.heap[right_index].key < self.heap[smallest_index].key:
                smallest_index = right_index

            if self.heap[cur].key > self.heap[smallest_index].key:
                steps.append({"swap": [self.heap[cur].key, self.heap[smallest_index].key]})
                self._swap(cur, smallest_index)
                cur = smallest_index
            else:
                break
        return steps

    def insert(self, key, data=None):
        self.heap.append(HeapNode(key, data))
        self.size += 1
        return self.heapify_up(self.size - 1)

    def extract_min(self):
        if self.size == 0:
            return None, []

        min_node = self.heap[0]
        self.heap[0] = self.heap[self.size - 1]
        self.heap.pop()
        self.size -= 1

        steps = []
        if self.size > 0:
            steps = self.heapify_down(0)
        return min_node, steps

    def is_empty(self):
        return self.size == 0

    def get_array(self):
        return [node.to_dict() for node in self.heap]