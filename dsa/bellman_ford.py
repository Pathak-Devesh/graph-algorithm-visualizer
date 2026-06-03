"""
Bellman-Ford shortest path implementation with step tracking.
Records comparisons, relaxations, convergence checks, negative-cycle
detection, and final path reconstruction for visualization or debugging.
"""

INF = 999999999


def bellman_ford_with_steps(graph, source, target=None):
    verts = graph.get_all_ids()
    n = len(verts)

    ids = []
    dist = []
    prev = []
    for i in range(n):
        ids.append(verts[i])
        dist.append(0 if verts[i] == source else INF)
        prev.append(-1)

    def find_index(vid):
        for i in range(len(ids)):
            if ids[i] == vid:
                return i
        return -1

    # Build an edge list while avoiding duplicate undirected edges.
    edges = []
    edge_set = set()
    for node_id in verts:
        for neighbor_id, weight in graph.get_neighbors(node_id):
            edge_key = tuple(sorted([node_id, neighbor_id]))
            if edge_key not in edge_set:
                edge_set.add(edge_key)
                edges.append((node_id, neighbor_id, weight))
                edges.append((neighbor_id, node_id, weight))

    steps = []

    steps.append({
        "type": "start",
        "source": source,
        "target": target,
        "iteration": 0,
        "message": f"Initializing Bellman-Ford from source {source}"
    })

    def build_distance_snapshot():
        snapshot = []
        for i in range(n):
            v = graph.get_vertex(ids[i])
            snapshot.append({
                "vertex": ids[i],
                "distance": dist[i],
                "predecessor": prev[i],
                "label": v.label if v else str(ids[i])
            })
        return snapshot

    # Relax all edges up to V-1 times.
    for iteration in range(1, n):
        updated_this_iteration = False

        steps.append({
            "type": "iteration_start",
            "iteration": iteration,
            "message": f"Starting iteration {iteration}/{n-1}",
            "distances": build_distance_snapshot()
        })

        for u, v, w in edges:
            ui = find_index(u)
            vi = find_index(v)

            if ui == -1 or vi == -1:
                continue

            if dist[ui] != INF:
                old_dist = dist[vi]
                potential_dist = dist[ui] + w

                steps.append({
                    "type": "compare",
                    "iteration": iteration,
                    "from": u,
                    "to": v,
                    "weight": w,
                    "current_dist": old_dist,
                    "potential_dist": potential_dist,
                    "dist_from": dist[ui],
                    "will_update": potential_dist < old_dist,
                    "message": f"Comparing edge {u} → {v}: current={old_dist}, potential={dist[ui]}+{w}={potential_dist}",
                    "distances": build_distance_snapshot()
                })

                if potential_dist < old_dist:
                    dist[vi] = potential_dist
                    prev[vi] = u
                    updated_this_iteration = True

                    steps.append({
                        "type": "relax",
                        "iteration": iteration,
                        "from": u,
                        "to": v,
                        "weight": w,
                        "old_dist": old_dist,
                        "new_dist": potential_dist,
                        "updated": True,
                        "message": f"✓ Relaxing edge {u} → {v}: {old_dist} → {potential_dist}",
                        "distances": build_distance_snapshot()
                    })

        steps.append({
            "type": "iteration_end",
            "iteration": iteration,
            "updated": updated_this_iteration,
            "message": f"Iteration {iteration} complete" +
                      (" (no updates)" if not updated_this_iteration else ""),
            "distances": build_distance_snapshot()
        })

        if not updated_this_iteration:
            steps.append({
                "type": "early_stop",
                "iteration": iteration,
                "message": "No updates in this iteration — algorithm converged early",
                "distances": build_distance_snapshot()
            })
            break

    # Check for a negative cycle with one additional pass.
    has_negative_cycle = False
    for u, v, w in edges:
        ui = find_index(u)
        vi = find_index(v)
        if ui != -1 and vi != -1 and dist[ui] != INF:
            if dist[ui] + w < dist[vi]:
                has_negative_cycle = True
                steps.append({
                    "type": "negative_cycle",
                    "from": u,
                    "to": v,
                    "message": f"⚠️ Negative cycle detected via edge {u} → {v}",
                    "distances": build_distance_snapshot()
                })
                break

    if has_negative_cycle:
        steps.append({
            "type": "error",
            "message": "Graph contains negative cycle — shortest paths undefined",
            "distances": build_distance_snapshot()
        })

    table = build_distance_snapshot()

    # Reconstruct the shortest path from target back to source.
    path = []
    if target is not None and not has_negative_cycle:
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
                "message": f"Shortest path: {' → '.join(map(str, path))} (distance: {dist[target_index]})",
                "distances": table
            })

    steps.append({
        "type": "complete",
        "message": "Bellman-Ford algorithm complete",
        "distances": table
    })

    target_index = find_index(target) if target is not None else -1
    return {
        "distances": table,
        "path": path,
        "path_distance": dist[target_index] if target_index != -1 else None,
        "steps": steps,
        "has_negative_cycle": has_negative_cycle
    }