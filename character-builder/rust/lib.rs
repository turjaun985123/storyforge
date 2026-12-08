//! storyforge / character-builder — Rust crate root.
//! UNVERIFIED — CI pending
//!
//! The head model lives in `../src/wgpu/head.rs` (the wgpu-side mirror of
//! the shared TS model); it is included here unchanged so CI can
//! cargo-check it and run the outline dumper against the golden fixtures.

#[path = "../src/wgpu/head.rs"]
pub mod head;

#[path = "../src/wgpu/torso.rs"]
pub mod torso;

#[path = "../src/wgpu/arm.rs"]
pub mod arm;

#[path = "../src/wgpu/hand.rs"]
pub mod hand;

#[path = "../src/wgpu/leg.rs"]
pub mod leg;

#[path = "../src/wgpu/foot.rs"]
pub mod foot;

#[path = "../src/wgpu/character.rs"]
pub mod character;

#[path = "../src/wgpu/prop.rs"]
pub mod prop;

#[path = "../src/wgpu/scene.rs"]
pub mod scene;

#[path = "../src/wgpu/story.rs"]
pub mod story;

#[path = "../src/wgpu/dsl.rs"]
pub mod dsl;

#[path = "../src/wgpu/svg.rs"]
pub mod svg;

#[path = "../src/wgpu/face.rs"]
pub mod face;

#[path = "../src/wgpu/expressions.rs"]
pub mod expressions;
