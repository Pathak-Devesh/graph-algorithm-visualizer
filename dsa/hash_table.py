"""
Hash table implementation using separate chaining for collision resolution.
Keys are hashed using a polynomial rolling hash function.
Supports insert, lookup, deletion, and load statistics.
"""


class ChainNode:
    def __init__(self, key, value):
        self.key = key
        self.value = value
        self.next = None


class HashTable:
    def __init__(self, size=17):
        self.table_size = size
        self.buckets = []
        for _ in range(self.table_size):
            self.buckets.append(None)
        self.count = 0

    def _hash(self, key):
        # Polynomial rolling hash: sum of ord(char) * 31^i for each character
        key_str = str(key)
        hash_value = 0
        for i in range(len(key_str)):
            power = 1
            for _ in range(i):
                power *= 31
            hash_value += ord(key_str[i]) * power
        return hash_value % self.table_size

    def put(self, key, value):
        idx = self._hash(key)
        cur = self.buckets[idx]
        while cur:
            if cur.key == key:
                cur.value = value
                return
            cur = cur.next
        node = ChainNode(key, value)
        node.next = self.buckets[idx]
        self.buckets[idx] = node
        self.count += 1

    def get(self, key):
        idx = self._hash(key)
        cur = self.buckets[idx]
        while cur:
            if cur.key == key:
                return cur.value
            cur = cur.next
        return None

    def remove(self, key):
        idx = self._hash(key)
        cur = self.buckets[idx]
        prev = None
        while cur:
            if cur.key == key:
                if prev:
                    prev.next = cur.next
                else:
                    self.buckets[idx] = cur.next
                self.count -= 1
                return True
            prev = cur
            cur = cur.next
        return False

    def get_all(self):
        result = []
        for i in range(self.table_size):
            cur = self.buckets[i]
            while cur:
                result.append({"key": cur.key, "value": cur.value})
                cur = cur.next
        return result

    def get_entries_display(self):
        entries = []
        for i in range(self.table_size):
            chain = []
            cur = self.buckets[i]
            while cur:
                chain.append({"key": cur.key, "value": str(cur.value)})
                cur = cur.next
            entries.append({"bucket": i, "chain": chain})
        return entries

    def get_stats(self):
        max_chain_length = 0
        used = 0
        for i in range(self.table_size):
            chain_length = 0
            cur = self.buckets[i]
            while cur:
                chain_length += 1
                cur = cur.next
            if chain_length > max_chain_length:
                max_chain_length = chain_length
            if chain_length > 0:
                used += 1
        return {
            "size": self.table_size,
            "count": self.count,
            "load": round(self.count / self.table_size, 3),
            "max_chain": max_chain_length,
            "used": used
        }