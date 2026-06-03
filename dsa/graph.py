"""
Graph data structure using an adjacency list representation.
Supports weighted undirected edges, spatial vertex coordinates,
and neighbor lookups for use with graph algorithm implementations.
"""


class EdgeNode:
    def __init__(self, destination, weight):
        self.destination = destination
        self.weight = weight


class AdjacencyListNode:
    def __init__(self, vertex_id, x=0, y=0, label=""):
        self.vertex_id = vertex_id
        self.x = x
        self.y = y
        self.label = label if label else str(vertex_id)
        self.edges = []

    def add_edge(self, destination, weight):
        for edge in self.edges:
            if edge.destination == destination:
                edge.weight = weight
                return
        self.edges.append(EdgeNode(destination, weight))

    def get_neighbors(self):
        result = []
        for edge in self.edges:
            result.append((edge.destination, edge.weight))
        return result


class Graph:
    def __init__(self):
        self.vertices = []
        self.vertex_map = []
        self.num_vertices = 0
        self.num_edges = 0

    # Linear scan over vertex_map to locate the storage index for a given vertex ID
    def _find_index(self, vertex_id):
        for i in range(len(self.vertex_map)):
            if self.vertex_map[i][0] == vertex_id:
                return self.vertex_map[i][1]
        return -1

    def add_vertex(self, vertex_id, x=0, y=0, label=""):
        if self._find_index(vertex_id) != -1:
            return False
        node = AdjacencyListNode(vertex_id, x, y, label)
        idx = len(self.vertices)
        self.vertices.append(node)
        self.vertex_map.append((vertex_id, idx))
        self.num_vertices += 1
        return True

    def add_edge(self, source, destination, weight=1):
        source_index = self._find_index(source)
        destination_index = self._find_index(destination)
        if source_index == -1 or destination_index == -1:
            return False
        self.vertices[source_index].add_edge(destination, weight)
        self.vertices[destination_index].add_edge(source, weight)
        self.num_edges += 1
        return True

    def get_neighbors(self, vertex_id):
        idx = self._find_index(vertex_id)
        if idx == -1:
            return []
        return self.vertices[idx].get_neighbors()

    def get_vertex(self, vertex_id):
        idx = self._find_index(vertex_id)
        if idx == -1:
            return None
        return self.vertices[idx]

    def get_all_ids(self):
        result = []
        for v in self.vertices:
            result.append(v.vertex_id)
        return result

    def to_dict(self):
        nodes = []
        edges = []
        for v in self.vertices:
            nodes.append({
                "id": v.vertex_id,
                "x": v.x,
                "y": v.y,
                "label": v.label
            })
            for e in v.edges:
                if v.vertex_id < e.destination:
                    edges.append({
                        "source": v.vertex_id,
                        "destination": e.destination,
                        "weight": e.weight
                    })
        return {"nodes": nodes, "edges": edges}

    def __str__(self):
        result = "Graph:\n"
        for v in self.vertices:
            neighbors_str = ", ".join([f"{d}(w={w})" for d, w in v.get_neighbors()])
            result += f"  {v.label}[{v.vertex_id}] -> [{neighbors_str}]\n"
        return result