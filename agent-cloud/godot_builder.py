"""Create a bounded, editable Godot 4 3D game. No generated executable model code."""
import json, hashlib, re
from pathlib import Path
from project_builder import default_design
SCRIPT="""extends Node3D
var player: MeshInstance3D
var target: Vector3 = Vector3.ZERO
var obstacles: Array[MeshInstance3D] = []
var elapsed: float = 0.0
var score: int = 0
var alive: bool = true
var label: Label
const SPEED: float = 5.0
const SPAWN_INTERVAL: float = 0.8

func box_mesh(dim: Vector3, tint: Color, pos: Vector3) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	var shape := BoxMesh.new()
	shape.size = dim
	node.mesh = shape
	var mat := StandardMaterial3D.new()
	mat.albedo_color = tint
	node.material_override = mat
	node.position = pos
	add_child(node)
	return node

func _ready() -> void:
	var camera := Camera3D.new()
	add_child(camera)
	camera.position = Vector3(0, 14, 13)
	camera.look_at(Vector3(0, 0, -3))
	camera.current = true
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55, -30, 0)
	light.shadow_enabled = true
	add_child(light)
	box_mesh(Vector3(12, 0.3, 40), Color(0.08, 0.12, 0.19), Vector3(0, -0.2, -8))
	player = box_mesh(Vector3(0.9, 0.7, 0.9), Color(0.25, 0.85, 1), Vector3(0, 0.5, 5))
	for x in [-5.7, 5.7]:
		box_mesh(Vector3(0.2, 0.5, 40), Color(0.15, 0.45, 0.65), Vector3(x, 0.2, -8))
	var hud := CanvasLayer.new()
	add_child(hud)
	label = Label.new()
	label.position = Vector2(20, 20)
	label.text = "DNZ 3D | Puan: 0"
	hud.add_child(label)
	if "--dnz-smoke" in OS.get_cmdline_user_args():
		var test_obstacle := spawn_obstacle(0.0, 5.0)
		assert(collides(test_obstacle))
		test_obstacle.position.x = 4.0
		assert(not collides(test_obstacle))
		print("DNZ_GODOT_RUNTIME_OK")
		get_tree().quit()

func spawn_obstacle(x: float, z: float) -> MeshInstance3D:
	var item := box_mesh(Vector3(1, 1, 1), Color(1, 0.22, 0.35), Vector3(x, 0.5, z))
	obstacles.append(item)
	return item

func collides(item: MeshInstance3D) -> bool:
	return absf(item.position.x - player.position.x) < 0.9 and absf(item.position.z - player.position.z) < 0.9

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch and event.pressed and not alive:
		get_tree().reload_current_scene()
		return
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		target.x = clampf((event.position.x / get_viewport().get_visible_rect().size.x - 0.5) * 10.0, -5.0, 5.0)
	if event.is_action_pressed("ui_accept") and not alive:
		get_tree().reload_current_scene()

func _process(delta: float) -> void:
	if not alive or not is_instance_valid(player):
		return
	target.x = clampf(target.x + Input.get_axis("ui_left", "ui_right") * delta * 8.0, -5.0, 5.0)
	player.position.x = move_toward(player.position.x, target.x, delta * 15.0)
	elapsed += delta
	if elapsed > SPAWN_INTERVAL:
		elapsed = 0.0
		spawn_obstacle(randf_range(-5.0, 5.0), -17.0)
	for item in obstacles.duplicate():
		item.position.z += delta * SPEED
		if collides(item):
			alive = false
			label.text = "Oyun bitti | Puan: %d | Dokun: tekrar" % score
			return
		if item.position.z > 10.0:
			obstacles.erase(item)
			item.queue_free()
			score += 1
	label.text = "DNZ 3D | Puan: %d" % score
"""
SCENE='[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://main.gd" id="1"]\n\n[node name="DNZGame" type="Node3D"]\nscript = ExtResource("1")\n'
def generate(prompt):
    design=default_design(prompt)
    title=design["title"]
    theme=design["theme"]
    colors={"space":("0.25, 0.85, 1","0.08, 0.12, 0.19"),"horror":("0.95, 0.28, 0.4","0.12, 0.04, 0.08"),"neon":("0.7, 0.45, 1","0.08, 0.04, 0.18")}
    player,ground=colors[theme]
    hard=any(x in prompt.lower() for x in ("zor","hızlı","hard"))
    easy=any(x in prompt.lower() for x in ("kolay","yavaş","easy"))
    speed,spawn=(7.0,0.5) if hard else (3.0,1.2) if easy else (5.0,0.8)
    script=SCRIPT.replace("const SPEED: float = 5.0",f"const SPEED: float = {speed}").replace("const SPAWN_INTERVAL: float = 0.8",f"const SPAWN_INTERVAL: float = {spawn}").replace("0.25, 0.85, 1",player).replace("0.08, 0.12, 0.19",ground)
    config='config_version=5\n\n[application]\nconfig/name='+json.dumps(title,ensure_ascii=False)+'\nrun/main_scene="res://main.tscn"\n\n[display]\nwindow/size/viewport_width=720\nwindow/size/viewport_height=960\nwindow/stretch/mode="canvas_items"\n\n[rendering]\nrenderer/rendering_method="gl_compatibility"\nrenderer/rendering_method.mobile="gl_compatibility"\n'
    return {"project.godot":config,"main.tscn":SCENE,"main.gd":script,"README.md":"# "+title+"\nGodot 4 editable 3D obstacle prototype. Touch or arrow keys to move. Touch after game over or Enter restarts. Not a finished commercial game.\n"}
def write_project(prompt,folder):
    folder=Path(folder);folder.mkdir(parents=True,exist_ok=True)
    files=generate(prompt)
    for name,body in files.items():(folder/name).write_text(body,encoding="utf-8")
    return {name:hashlib.sha256(body.encode()).hexdigest() for name,body in files.items()}
if __name__=="__main__":
    import argparse
    p=argparse.ArgumentParser();p.add_argument("prompt");p.add_argument("folder");a=p.parse_args()
    print(json.dumps(write_project(a.prompt,a.folder),indent=2))
