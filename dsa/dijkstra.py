"""
Dijkstra's Shortest Path Algorithm

Computes the shortest path from a source vertex to all other vertices
in a weighted graph with non-negative edge weights.

This implementation records intermediate steps for visualization.
"""

from dsa.min_heap import MinHeap

INF = 999999999


def dijkstra_with_steps(graph, source, target=None):
    verts = graph.get_all_ids()
    n = len(verts)

    ids = []
    dist = []
    prev = []
    visited = []

    for i in range(n):
        ids.append(verts[i])
        dist.append(0 if verts[i] == source else INF)
        prev.append(-1)
        visited.append(False)

    def find_index(vid):
        for i in range(len(ids)):
            if ids[i] == vid:
                return i
        return -1

    steps = []
    pq = MinHeap()
    pq.insert(0, source)

    steps.append({
        "type": "start",
        "source": source,
        "target": target,
        "heap": pq.get_array(),
        "heap_action": "init",
        "heap_node": {"key": 0, "data": source}
    })

    # Main Dijkstra loop
    while not pq.is_empty():
        min_node, _ = pq.extract_min()
        if min_node is None:
            break

        cur = min_node.data
        current_distance = min_node.key
        current_index = find_index(cur)

        if visited[current_index]:
            continue

        visited[current_index] = True

        steps.append({
            "type": "visit",
            "vertex": cur,
            "distance": current_distance,
            "heap": pq.get_array(),
            "heap_action": "extract",
            "heap_node": {"key": current_distance, "data": cur}
        })

        if target is not None and cur == target:
            steps.append({
                "type": "found",
                "vertex": target,
                "distance": current_distance,
                "heap": pq.get_array(),
                "heap_action": "none",
                "heap_node": None
            })
            break

        for nid, w in graph.get_neighbors(cur):
            neighbor_index = find_index(nid)
            if neighbor_index == -1 or visited[neighbor_index]:
                continue

            tentative_distance = current_distance + w
            if tentative_distance < dist[neighbor_index]:
                old_distance = dist[neighbor_index]
                dist[neighbor_index] = tentative_distance
                prev[neighbor_index] = cur
                pq.insert(tentative_distance, nid)

                steps.append({
                    "type": "relax",
                    "from": cur,
                    "to": nid,
                    "weight": w,
                    "old_dist": old_distance,
                    "new_dist": tentative_distance,
                    "heap": pq.get_array(),
                    "heap_action": "insert",
                    "heap_node": {"key": tentative_distance, "data": nid}
                })

    # Build final distance table
    table = []
    for i in range(n):
        v = graph.get_vertex(ids[i])
        table.append({
            "vertex": ids[i],
            "distance": dist[i],
            "predecessor": prev[i],
            "visited": visited[i],
            "label": v.label if v else str(ids[i])
        })

    # Reconstruct shortest path (if target provided)
    path = []
    if target is not None:
        target_index = find_index(target)
        if target_index != -1 and dist[target_index] < INF:
            current_vertex = target
            while current_vertex != -1:
                path.append(current_vertex)
                current_vertex = prev[find_index(current_vertex)]

            reversed_path = []
            for i in range(len(path) - 1, -1, -1):
                reversed_path.append(path[i])
            path = reversed_path

            steps.append({
                "type": "path",
                "path": path,
                "total": dist[target_index],
                "heap": [],
                "heap_action": "none",
                "heap_node": None
            })

    target_index = find_index(target) if target is not None else -1
    return {
        "distances": table,
        "path": path,
        "path_distance": dist[target_index] if target_index != -1 else None,
        "steps": steps
    }