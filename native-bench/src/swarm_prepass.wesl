import bevy_pbr::{
    prepass::io::{Vertex, VertexOutput, decompress_vertex},
    render::{mesh_functions, view_transformations::position_world_to_clip},
};
import bevy_render::globals::Globals;

import super::gait::animate;

@group(0) @binding(1) var<uniform> globals: Globals;

@vertex
fn vertex(packed: Vertex) -> VertexOutput {
    var out: VertexOutput;
    let in = decompress_vertex(packed, packed.instance_index);
    let phase = f32(mesh_functions::get_tag(packed.instance_index)) * 0.7;
    let local = animate(in.position, globals.time, phase);
    let world_from_local = mesh_functions::get_world_from_local(packed.instance_index);
    out.world_position = mesh_functions::mesh_position_local_to_world(world_from_local, vec4<f32>(local, 1.0));
    out.position = position_world_to_clip(out.world_position.xyz);
@if(UNCLIPPED_DEPTH_ORTHO_EMULATION) {
    out.unclipped_depth = out.position.z;
    out.position.z = min(out.position.z, 1.0);
}
@if(VERTEX_UVS_A)
    out.uv = in.uv;
@if(NORMAL_PREPASS_OR_DEFERRED_PREPASS && VERTEX_NORMALS)
    out.world_normal = mesh_functions::mesh_normal_local_to_world(in.normal, packed.instance_index);
@if(VERTEX_OUTPUT_INSTANCE_INDEX)
    out.instance_index = packed.instance_index;
    return out;
}
