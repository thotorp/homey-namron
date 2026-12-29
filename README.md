# Namron switches for Homey

A private Homey Pro app for Namron's battery powered Z-Wave switches. It is installed with
`homey app install` and shares its app ID with the Namron app, so existing switches and flows are kept.

- **Models:** 4512711, 4512712/30, 4512713, 4512714/22, 4512720/31 and 4512774/75.
- **Repair:** Homey does not offer repair for Z-Wave devices, so it is on the app's settings page. It shows
  that a switch gets through, and lets a newly added switch run the flows of one that
  dropped out of the network. The old device must stay in Homey.
- **Battery:** read right after a button press, at most twice a day. The device settings show when.
  "Read all batteries now" on the settings page reads each switch at its next press instead.
- **Dimming:** the "Dim while the button is held" card runs twice a second with a Step tag. Use the tag
  in "Set relative dim level" on the lights.
- **More triggers:** two or three quick presses, and one card for any button with tags.

Do not install the store version on top of this one, and do not uninstall either of them: that removes
the switches from Homey.

Run the tests with `npm test`.

Based on Namron's app by Pål Hefre, Filip Andre Larsen Tomren, Åsmund Bakke Bø and Wang Wendong. GPL-3.0.
