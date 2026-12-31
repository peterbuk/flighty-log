# Flighty log

Turns your [Flighty](https://flighty.com) export into an animated map of your year: a tall 1080 × 1920 video for social media, plus a web page that plays the same thing.

<p align="center">
  <img src="docs/demo.gif" width="300" alt="Animated map: a plane flies each trip in turn, with the airline, cities, date and miles below, then the year's totals">
</p>

<p align="center">
  <img src="docs/title.jpg" width="23%" alt="Title screen: 2025 in flights, over a map of every route">
  <img src="docs/flight.jpg" width="23%" alt="A flight from Toronto to Reykjavík, part of a trip named Winter in Iceland">
  <img src="docs/trip.jpg" width="23%" alt="A flight from Tokyo to Vancouver, part of a trip named Japan with friends">
  <img src="docs/totals.jpg" width="23%" alt="Closing totals: miles, flights, time in the air, airports and airlines">
</p>

<p align="center"><em>Made from the sample flights in this project. The real video is sharper and smoother than this GIF.</em></p>

It runs on your own computer, and your flights are not uploaded anywhere.

## What you need

- A CSV export from the Flighty app
- [Node.js](https://nodejs.org) 22.12 or newer
- Chrome, Edge or Chromium

## Make your video

### 1. Get this project

Use the green **Code** button on GitHub, choose **Download ZIP**, and unzip it. Or, with git, clone it.

Open a terminal (Terminal on Mac, PowerShell on Windows) and go to the folder. Type `cd` and a space, drag the folder into the window, then press Enter.

### 2. Install what it uses

```
npm install
```

You only need to do this once.

### 3. Try the sample

```
node make.mjs examples/sample.csv --stills 0,4,8,-1
```

This saves a few frames from made-up flights to `output/flights-2025.jpg`. If the picture is there, everything works.

### 4. Export your flights from Flighty

In the Flighty app, open your profile, then **Settings**, and look for **Account Data** and **Export Your Flights**. The wording can differ between versions. Save the CSV file to your computer.

### 5. Make the video

```
node make.mjs path/to/FlightyExport.csv
```

Replace `path/to/FlightyExport.csv` with your file. You can drag the file into the terminal instead of typing its location. If the location has spaces, put it in quotes.

A video usually takes several minutes. You'll find these in the `output` folder:

- `flights-<year>.mp4`: the video
- `flights-<year>.html`: the same animation as a web page

The first frame works as a thumbnail, and the last frame matches it so the video loops.

## Name your trips (optional)

Open the CSV in a spreadsheet app and add a row above a trip's first flight, with only the trip's name in the first column:

```
Japan with friends
2025-10-10,JAL,4,YVR,NRT,...
2025-10-20,ANA,5,HND,YVR,...
```

The name shows above each flight, with a short pause between trips. For flights that aren't part of a named trip, add a row with just `-`. Save the file as CSV. [`examples/sample.csv`](examples/sample.csv) shows both.

## Options

Add these to the end of the command. For example: `node make.mjs path/to/FlightyExport.csv --name "Bob" --units km`

| Option | What it does |
| --- | --- |
| `--year 2025` | Picks the year. The default is the latest year with a completed flight |
| `--units km` | Shows kilometres instead of miles |
| `--name "Bob"` | Puts a name in the title, such as "Bob’s 2025 flights" |
| `--title "My 2025"` | Replaces the whole opening and closing title. Overrides `--name` |
| `--seconds 25` | Sets a target length. The default is 30. Quiet years run shorter and busy ones longer |
| `--match-km 50000` | Scales distances to match the total kilometres in your Flighty Passport |
| `--fps 30` | Sets frames per second. The default is 60, and 30 is about twice as fast to make |
| `--out my-folder` | Saves the results in another folder |
| `--page-only` | Makes the web page and skips the video |
| `--stills=1,5,-1` | Saves a picture of those seconds instead of a video. Negative numbers count back from the end |

## If something goes wrong

- **"No Chrome, Edge or Chromium found":** run `npx @puppeteer/browsers install chrome@stable --path .cache`, then try again. If your browser is in an unusual place, set `CHROME_PATH` to its location.
- **"This doesn't look like a Flighty export":** a column is missing. Export the file again, and don't change the column names in the first row.
- **A flight is missing:** canceled flights, flights that haven't happened yet and unknown airports are skipped. The terminal lists each one and why.
- **An airline shows letters instead of a logo:** the logo couldn't be downloaded. Check your internet connection, or save a square PNG as `logos/XX.png`, where `XX` is the airline's two-letter code.

## Privacy

A Flighty export can hold booking codes, seats and notes. The animation doesn't use them. The only thing sent online while making a video is an airline's code, to download its logo from pics.avs.io. Each logo is saved in `logos/`, so it's only downloaded once.

Git ignores CSV files, videos and the web pages and pictures this makes, so you won't publish yours by accident. To make a copy of one year without booking codes, seats and notes, run:

```
node lib/clean.mjs path/to/FlightyExport.csv clean-2025.csv 2025
```

Dates, routes, times and trip names stay in that copy.

## Change the look

| File | What it controls |
| --- | --- |
| `src/map.js` | Map drawing and colours |
| `src/style.css` | Text sizes, colours and positions |
| `src/app.js` | Layout, labels and totals |
| `src/camera.js` | Timing and camera. A higher `calm` means fewer and smaller zooms |
| `lib/data.mjs` | Reading the CSV, distances, time zones and logos |
| `lib/render.mjs` | Building the web page and recording the video |

Use `--stills` to check a change in seconds before making a full video.

## License

The code is under the [MIT License](LICENSE): use it, change it and share it however you like. The font and map data keep their own licenses, listed below.

## Credits

The design is inspired by the Passport in [Flighty](https://flighty.com). Thanks to the Flighty team for a great app. This is an unofficial project and isn't affiliated with or endorsed by Flighty.

- **Map:** Natural Earth
- **Airports:** OurAirports and OpenFlights (ODbL)
- **Font:** D-DIN (SIL Open Font License, in `fonts/`)
- **Airline logos:** logo files aren't included; they belong to the airlines

## Disclaimer

This script is AI-generated. Use it at your own discretion.
