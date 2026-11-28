export function mockHass(over = {}) {
  const calls = [];
  const hass = {
    calls,
    states: {
      "light.lamp": { state: "on", attributes: { friendly_name: "Floor lamp", supported_color_modes: ["color_temp", "hs"], brightness: 128, color_mode: "color_temp", color_temp_kelvin: 2700, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, hs_color: [30, 50], rgb_color: [255, 200, 128], effect_list: ["rainbow", "pulse"], effect: "pulse" } },
      "light.dimmer": { state: "on", attributes: { friendly_name: "Desk", supported_color_modes: ["brightness"], brightness: 255 } },
      "light.plain": { state: "off", attributes: { friendly_name: "Hall", supported_color_modes: ["onoff"] } },
      "light.ct": { state: "on", attributes: { friendly_name: "Kitchen", supported_color_modes: ["color_temp"], brightness: 51, color_temp_kelvin: 4000, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 5000 } },
      "light.gone": { state: "unavailable", attributes: { friendly_name: "Porch" } },
      "light.xss": { state: "on", attributes: { friendly_name: "<img src=x onerror=alert(1)>", supported_color_modes: ["brightness"], brightness: 10 } },
    },
    callService(...a) { calls.push(a); },
    ...over,
  };
  return hass;
}
