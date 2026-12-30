// Evita que se abra una consola extra en Windows al usar la app ya compilada.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    groma_lib::run()
}
