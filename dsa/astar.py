"""
A* pathfinding with step-by-step execution tracking for visualization.
Records heap operations, vertex visits, edge relaxations, and path
reconstruction as discrete steps for front-end or educational tooling.
"""

import math
from dsa.astar_heap import AStarMinHeap


INF = 999999999
SCALE = 50.0


def _heuristic(graph, node_id, target_id):
    if target_id is None:
        return 0.0
    u = graph.get_vertex(node_id)
    v = graph.get_vertex(target_id)
    if u is None or v is None:
        return 0.0
    dx = u.x - v.x
    dy = u.y - v.y
    return math.sqrt(dx * dx + dy * dy) / SCALE


def astar_with_steps(graph, source, target=None):
    vertex_ids = graph.get_all_ids()
    n = len(vertex_ids)

    ids = []
    g = []
    predecessor = []
    visited = []

    for i in range(n):
        ids.append(vertex_ids[i])
        g.append(0 if vertex_ids[i] == source else INF)
        predecessor.append(-1)
        visited.append(False)

    def find_index(vid):
        for i in range(len(ids)):
            if ids[i] == vid:
                return i
        return -1

    # Pre-compute heuristic values for all vertices
    h_val = {}
    for vid in ids:
        h_val[vid] = round(_heuristic(graph, vid, target), 2)

    pq = AStarMinHeap()
    src_h = h_val[source]
    src_f = round(src_h, 2)
    pq.insert(src_f, 0, src_h, source)

    steps = []

    # Record initial state after inserting source into heap
    steps.append({
        "type":        "start",
        "source":      source,
        "target":      target,
        "heap":        pq.get_array(),
        "heap_action": "init",
        "heap_node":   {
            "key":  src_f,
            "data": source,
            "f":    src_f,
            "g":    0,
            "h":    src_h
        }
    })

    # Main A* loop — extract lowest f-cost node and expand neighbors
    while not pq.is_empty():

        heap_before_extract = pq.get_array()

        min_node = pq.extract_min()
        if min_node is None:
            break

        cur = min_node.node_id
        current_index = find_index(cur)

        if visited[current_index]:
            continue
        visited[current_index] = True

        cur_g = g[current_index]
        cur_h = h_val[cur]
        cur_f = round(cur_g + cur_h, 2)

        # Capture visit step using heap state before extraction
        steps.append({
            "type":        "visit",
            "vertex":      cur,
            "distance":    cur_g,
            "g":           cur_g,
            "h":           cur_h,
            "f":           cur_f,
            "heap":        heap_before_extract,
            "heap_action": "extract",
            "heap_node":   {
                "key":  cur_f,
                "data": cur,
                "f":    cur_f,
                "g":    cur_g,
                "h":    cur_h
            }
        })

        # Early exit when target is reached
        if target is not None and cur == target:
            steps.append({
                "type":        "found",
                "vertex":      target,
                "distance":    cur_g,
                "g":           cur_g,
                "h":           0.0,
                "f":           float(cur_g),
                "heap":        pq.get_array(),
                "heap_action": "none",
                "heap_node":   None
            })
            break

        # Relax edges to unvisited neighbors
        for nid, w in graph.get_neighbors(cur):
            neighbor_index = find_index(nid)
            if neighbor_index == -1 or visited[neighbor_index]:
                continue

            tent_g = cur_g + w
            if tent_g < g[neighbor_index]:
                old_g = g[neighbor_index]
                g[neighbor_index] = tent_g
                predecessor[neighbor_index] = cur

                neighbor_h = h_val[nid]
                neighbor_f = round(tent_g + neighbor_h, 2)

                pq.insert(neighbor_f, tent_g, neighbor_h, nid)

                steps.append({
                    "type":        "relax",
                    "from":        cur,
                    "to":          nid,
                    "weight":      w,
                    "old_dist":    old_g,
                    "new_dist":    tent_g,
                    "g":           tent_g,
                    "h":           neighbor_h,
                    "f":           neighbor_f,
                    "heap":        pq.get_array(),
                    "heap_action": "insert",
                    "heap_node":   {
                        "key":  neighbor_f,
                        "data": nid,
                        "f":    neighbor_f,
                        "g":    tent_g,
                        "h":    neighbor_h
                    }
                })

    # Build final distances table for all vertices
    table = []
    for i in range(n):
        v = graph.get_vertex(ids[i])
        table.append({
            "vertex":      ids[i],
            "distance":    g[i],
            "predecessor": predecessor[i],
            "visited":     visited[i],
            "label":       v.label if v else str(ids[i]),
            "g":           g[i],
            "h":           h_val[ids[i]]
        })

    # Reconstruct shortest path by walking predecessor chain
    path = []
    target_index = find_index(target) if target is not None else -1

    if target_index != -1 and g[target_index] < INF:
        c = target
        while c != -1:
            path.append(c)
            idx = find_index(c)
            c = predecessor[idx] if idx != -1 else -1
        path.reverse()

        steps.append({
            "type":        "path",
            "path":        path,
            "total":       g[target_index],
            "heap":        [],
            "heap_action": "none",
            "heap_node":   None
        })

    return {
        "distances":     table,
        "path":          path,
        "path_distance": g[target_index] if target_index != -1 else None,
        "steps":         steps,
        "algorithm":     "astar"
    }