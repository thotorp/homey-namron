# Namron switches for Homey

<p align="center">
  <img src="docs/images/overview.png" alt="Namron switches for Homey: battery powered wall switches talk to Homey over Z-Wave" width="100%">
</p>

<p>
  <a href="https://homey.app/"><img src="docs/images/badge-homey.svg" alt="Homey: Pro app"></a>
  <img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fthotorp%2Fhomey-namron%2Fmain%2Fapp.json&query=%24.version&label=version&color=2ea44f" alt="App version">
  <img src="https://img.shields.io/badge/Homey%20Pro-%E2%89%A5%2013.2.0-475569" alt="Requires Homey Pro 13.2.0 or newer">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="License: GPL-3.0"></a>
</p>

**[Installation](#installation)** · **[Screenshots](#screenshots)** · **[Supported switches](#supported-switches)** · **[Replacing a switch](#replacing-a-switch)** · **[Battery](#battery)** · **[Flow cards](#flow-cards)** · **[Development](#development)**

**Namron switches for Homey** is an unofficial Homey Pro app for Namron's battery powered Z-Wave
wall switches. It adds what the official app lacks: replacing a switch that has dropped out of the
network, battery levels you can trust, and dimming by holding a button.

> [!IMPORTANT]
> This app has the same app ID as the official Namron app and takes its place, so existing switches
> and Flows are kept. It only supports the [switches below](#supported-switches). **Do not install it
> if you have other Namron devices**, such as thermostats, dimmers or Zigbee devices: they will stop
> working.

## Highlights

- **Replace a switch.** A new switch runs all Flows of the old one. Nothing has to be rebuilt.
- **Battery with a date.** See the level and when it was last read, for every switch in one place.
- **Dim from any switch.** Hold a button to dim up or down.
- **More triggers.** Two or three quick presses, and one card that covers every button.
- **Your Flows keep working.** The Flow cards of the official app for these switches are still here.

## Installation

The app is not in the Homey App Store. Install it from source with the
[Homey CLI](https://apps.developer.homey.app/the-basics/getting-started/homey-cli):

```bash
git clone https://github.com/thotorp/homey-namron.git
cd homey-namron
homey app install
```

- **Do not uninstall the official app first.** Uninstalling removes the switches from Homey.
- **Turn off automatic updates** for the app. An update from the App Store replaces this app with the
  official one.

## Screenshots

<p>
  <a href="docs/screenshots/start.png"><img src="docs/screenshots/start.png" alt="App settings: all switches with battery level" width="250"></a>
  <a href="docs/screenshots/settings.png"><img src="docs/screenshots/settings.png" alt="App settings: a button was pressed, and the switch can replace an old one" width="250"></a>
</p>

The app settings, with sample names and values.

## Supported switches

| Model | Channels |
| --- | --- |
| 4512711 | 4, remote control |
| 4512712, 4512730 | 1 |
| 4512713 | 1 |
| 4512714, 4512722 | 4 |
| 4512720, 4512731 | 2 |
| 4512774, 4512775 | 4 |

Only the 4512714 has been tested on real switches. The others use the same code and the button layout
of the official app. Replacing a switch and dimming have so far only been checked by the automated tests.

## Replacing a switch

Homey does not offer repair for Z-Wave devices, so this is done in the app settings.

1. Press a button on the switch. If the light blinks three times, it has dropped out of the network.
2. **Keep the old device in Homey**, and add the switch again as a new device. Press a button every 3 to
   4 seconds while pairing, or the switch falls asleep before Homey is finished.
3. Open the app settings and press a button on the switch.
4. Choose the old switch and select **Run the flows of the old switch**.

The Flows still belong to the old device, so it must stay in Homey. The replacement can be undone in
the app settings.

## Battery

The switches sleep, and Homey can only ask for the battery level when a switch reports that it is awake.
An ordinary press is not enough.

- **Automatically:** new switches are set to wake up once a week.
- **Now:** select **Read all batteries now** in the app settings. Then hold both buttons in the top row
  of each switch for two seconds, and release.

> [!WARNING]
> Do not hold the buttons for longer. After three seconds the switch enters pairing mode, and after ten
> seconds it is reset and drops out of Homey.

Switches that were added with an older app may have the wake-up interval set to 0. Set it to 604800
seconds in the device's advanced settings to have them wake up once a week.

## Flow cards

| Type | Card |
| --- | --- |
| Trigger | On button is used, Off button is used (pressed, held or released) |
| Trigger | Brightness, On/off, All on, All off and Scene button is used, on the models that have them |
| Trigger | Dim while the button is held |
| Trigger | A button is pressed several times (two or three) |
| Trigger | Any button is used, with the group, button and mode as tags |

**To dim a light,** use **Dim while the button is held** and add the light's own card
**Set relative dim level** with the **Step** tag. The card runs twice a second until the button is
released.

A double press also triggers the card for a single press.

## Development

```bash
npm test
homey app validate --level debug
homey app install
```

There are no dependencies. The tests run the real driver and device code against a small stand-in for
the Homey SDK.

## Credits

Based on Namron's app by Pål Hefre, Filip Andre Larsen Tomren, Åsmund Bakke Bø and Wang Wendong, which
is also where the icons and product images come from.

## Disclaimer

This is a community project. It is not made by, affiliated with or endorsed by Namron.
Product names and logos belong to their owners and are used only to show what the app
works with. The Homey logo is a trademark of Athom B.V.

## License

GPL-3.0, see [LICENSE](LICENSE).
