# Namron switches for Homey

An unofficial Homey Pro app for Namron's battery powered Z-Wave switches. It is not made or supported by
Namron, and is not in the Homey App Store.

> **Warning:** this app has the same app ID as the official Namron app and takes its place when installed,
> so existing switches and flows are kept. It only supports the switches below. Do not install it if you
> have other Namron devices, such as thermostats, dimmers or Zigbee devices: they will stop working.

Install it with the [Homey CLI](https://apps.developer.homey.app/the-basics/getting-started/homey-cli):
`homey app install`

- **Models:** 4512711, 4512712/30, 4512713, 4512714/22, 4512720/31 and 4512774/75.
- **Repair:** Homey does not offer repair for Z-Wave devices, so it is on the app's settings page. It shows
  that a switch gets through, and lets a newly added switch run the flows of one that
  dropped out of the network. The old device must stay in Homey.
- **Battery:** the switches only answer when they are awake, and a button press does not wake them enough.
  New switches are set to wake up once a week. "Read all batteries now" on the settings page shows how to
  wake them by hand. The settings page shows when each level was read.
- **Dimming:** the "Dim while the button is held" card runs twice a second with a Step tag. Use the tag
  in "Set relative dim level" on the lights.
- **More triggers:** two or three quick presses, and one card for any button with tags.

Do not uninstall the app, that removes the switches from Homey. Updating from the App Store replaces this
app with the official one.

Run the tests with `npm test`.

Based on Namron's app by Pål Hefre, Filip Andre Larsen Tomren, Åsmund Bakke Bø and Wang Wendong. GPL-3.0.
