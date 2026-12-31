const HIP_HEIGHT: f32 = 0.36;
const STRIDE_RATE: f32 = 9.0;

fn animate(position: vec3<f32>, time: f32, phase: f32) -> vec3<f32> {
    let cycle = time * STRIDE_RATE + phase;
    var moved = position;
    if position.y < HIP_HEIGHT {
        let side = sign(position.x);
        let swing = (HIP_HEIGHT - position.y) / HIP_HEIGHT;
        moved.z += side * sin(cycle) * 0.22 * swing;
        moved.y += max(0.0, side * cos(cycle)) * 0.08 * swing;
    }
    moved.y += abs(sin(cycle)) * 0.07;
    return moved;
}
