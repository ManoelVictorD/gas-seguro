// gas-seguro — suporte da válvula (servo SG90 → registro do botijão).
// Fonte OpenSCAD paramétrica — ajuste as medidas ao seu registro.
// Imprimir em PETG (resiste melhor ao calor da cozinha que o PLA).

servo_width = 23;      // SG90: 23 x 12 x 29 mm
servo_depth = 12;
servo_height = 29;
plate_thickness = 4;
mount_hole_d = 3.2;    // parafusos M3
valve_shaft_d = 8;     // eixo do registro (meça o seu)
arm_length = 28;       // braço de alavanca até o registro

module servo_mount() {
    difference() {
        cube([servo_width + 8, servo_depth + 8, plate_thickness]);
        translate([4, 4, -1])
            cube([servo_width, servo_depth, plate_thickness + 2]);
    }
    // Furos de fixação
    for (x = [2, servo_width + 6])
        for (y = [2, servo_depth + 6])
            translate([x, y, -1])
                cylinder(h = plate_thickness + 2, d = mount_hole_d);
}

module valve_arm() {
    difference() {
        cube([arm_length, 10, plate_thickness]);
        translate([arm_length - 6, 5, -1])
            cylinder(h = plate_thickness + 2, d = valve_shaft_d);
        translate([4, 5, -1])
            cylinder(h = plate_thickness + 2, d = 3.2);
    }
}

servo_mount();
translate([0, servo_depth + 12, 0]) valve_arm();

echo("gas-seguro: suporte da válvula — ajuste valve_shaft_d ao seu registro antes de imprimir.");
