"""
Floyd-Warshall all-pairs shortest path implementation.
Records matrix initialization, per-phase updates, negative-cycle
detection, and path reconstruction for step-by-step visualization.
"""

INF = 999999999


def floyd_warshall_with_steps(graph, source=None, target=None):
    verts = graph.get_all_ids()
    n = len(verts)

    # Map between vertex IDs and matrix indices
    vertex_to_idx = {}
    idx_to_vertex = {}
    for i in range(n):
        vertex_to_idx[verts[i]] = i
        idx_to_vertex[i] = verts[i]

    # Initialize distance and next-hop matrices
    dist = []
    next_node = []
    for i in range(n):
        dist_row = []
        next_row = []
        for j in range(n):
            if i == j:
                dist_row.append(0)
                next_row.append(-1)
            else:
                dist_row.append(INF)
                next_row.append(-1)
        dist.append(dist_row)
        next_node.append(next_row)

    # Populate matrix with direct edge weights
    for node_id in verts:
        i = vertex_to_idx[node_id]
        for neighbor_id, weight in graph.get_neighbors(node_id):
            j = vertex_to_idx[neighbor_id]
            dist[i][j] = weight
            next_node[i][j] = neighbor_id

    def copy_matrix(matrix):
        result = []
        for row in matrix:
            result.append(row[:])
        return result

    def get_vertex_label(vertex_id):
        v = graph.get_vertex(vertex_id)
        return v.label if v else str(vertex_id)

    steps = []

    steps.append({
        "type": "fw_init",
        "message": f"Initialized {n}×{n} distance matrix",
        "matrix": copy_matrix(dist),
        "vertex_map": idx_to_vertex.copy(),
        "n": n
    })

    # Main Floyd-Warshall triple loop — relax all pairs through each intermediate vertex
    for k in range(n):
        k_vertex = idx_to_vertex[k]
        k_label = get_vertex_label(k_vertex)

        steps.append({
            "type": "fw_phase_start",
            "k": k,
            "k_vertex": k_vertex,
            "k_label": k_label,
            "message": f"Phase {k+1}/{n}: Using vertex {k_vertex} ({k_label}) as intermediate",
            "matrix": copy_matrix(dist),
            "vertex_map": idx_to_vertex.copy()
        })

        for i in range(n):
            for j in range(n):
                i_vertex = idx_to_vertex[i]
                j_vertex = idx_to_vertex[j]
                i_label = get_vertex_label(i_vertex)
                j_label = get_vertex_label(j_vertex)

                if dist[i][k] != INF and dist[k][j] != INF:
                    new_dist = dist[i][k] + dist[k][j]
                    old_dist = dist[i][j]

                    if new_dist < old_dist:
                        dist[i][j] = new_dist
                        next_node[i][j] = next_node[i][k]

                        steps.append({
                            "type": "fw_update",
                            "k": k,
                            "k_vertex": k_vertex,
                            "i": i,
                            "j": j,
                            "i_vertex": i_vertex,
                            "j_vertex": j_vertex,
                            "i_label": i_label,
                            "j_label": j_label,
                            "k_label": k_label,
                            "old_dist": old_dist,
                            "new_dist": new_dist,
                            "dist_i_k": dist[i][k],
                            "dist_k_j": dist[k][j],
                            "message": f"dist[{i_vertex}][{j_vertex}] updated: {old_dist} → {new_dist} (via {k_vertex})",
                            "matrix": copy_matrix(dist),
                            "vertex_map": idx_to_vertex.copy()
                        })

        steps.append({
            "type": "fw_phase_end",
            "k": k,
            "k_vertex": k_vertex,
            "k_label": k_label,
            "message": f"Phase {k+1} complete - all pairs checked with k={k_vertex}",
            "matrix": copy_matrix(dist),
            "vertex_map": idx_to_vertex.copy()
        })

    # Check for negative cycles via negative diagonal values
    has_negative_cycle = False
    for i in range(n):
        if dist[i][i] < 0:
            has_negative_cycle = True
            i_vertex = idx_to_vertex[i]
            steps.append({
                "type": "fw_negative_cycle",
                "vertex": i_vertex,
                "message": f"⚠️ Negative cycle detected: dist[{i_vertex}][{i_vertex}] = {dist[i][i]}",
                "matrix": copy_matrix(dist),
                "vertex_map": idx_to_vertex.copy()
            })
            break

    if has_negative_cycle:
        steps.append({
            "type": "fw_error",
            "message": "Graph contains negative cycle — shortest paths undefined",
            "matrix": copy_matrix(dist),
            "vertex_map": idx_to_vertex.copy()
        })

    # Build distance table from source or for all pairs
    table = []
    if source is not None:
        source_index = vertex_to_idx.get(source, -1)
        if source_index != -1:
            for j in range(n):
                j_vertex = idx_to_vertex[j]
                table.append({
                    "vertex": j_vertex,
                    "distance": dist[source_index][j],
                    "predecessor": -1,
                    "label": get_vertex_label(j_vertex)
                })
    else:
        for i in range(n):
            i_vertex = idx_to_vertex[i]
            for j in range(n):
                j_vertex = idx_to_vertex[j]
                table.append({
                    "from": i_vertex,
                    "to": j_vertex,
                    "distance": dist[i][j],
                    "label": get_vertex_label(j_vertex)
                })

    # Reconstruct shortest path between source and target
    path = []
    path_distance = None

    if source is not None and target is not None and not has_negative_cycle:
        source_index = vertex_to_idx.get(source, -1)
        target_index = vertex_to_idx.get(target, -1)

        if source_index != -1 and target_index != -1 and dist[source_index][target_index] < INF:
            path_distance = dist[source_index][target_index]
            path = reconstruct_path(source_index, target_index, next_node, idx_to_vertex)

            if path:
                steps.append({
                    "type": "fw_path",
                    "path": path,
                    "total": path_distance,
                    "message": f"Shortest path: {' → '.join(map(str, path))} (distance: {path_distance})",
                    "matrix": copy_matrix(dist),
                    "vertex_map": idx_to_vertex.copy()
                })

    steps.append({
        "type": "fw_complete",
        "message": "Floyd-Warshall algorithm complete",
        "matrix": copy_matrix(dist),
        "vertex_map": idx_to_vertex.copy()
    })

    return {
        "distances": table,
        "path": path,
        "path_distance": path_distance,
        "steps": steps,
        "matrix": dist,
        "vertex_map": idx_to_vertex,
        "has_negative_cycle": has_negative_cycle
    }


def reconstruct_path(start_idx, end_idx, next_node, idx_to_vertex):
    if next_node[start_idx][end_idx] == -1:
        return []

    path = [idx_to_vertex[start_idx]]
    current = start_idx

    while current != end_idx:
        next_vertex = next_node[current][end_idx]

        if next_vertex == -1:
            return []

        next_idx = -1
        for idx, vid in idx_to_vertex.items():
            if vid == next_vertex:
                next_idx = idx
                break

        if next_idx == -1:
            return []

        path.append(next_vertex)
        current = next_idx

        # Guard against infinite loops caused by malformed next_node entries
        if len(path) > len(idx_to_vertex) + 1:
            return []

    return path