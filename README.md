# Itergo

My friends and I keep sending each other places we want to go, and then we never go. I'm building Itergo to fix that.

You throw ideas into a shared plan, turn the plan into a real trip, keep track of the days and who paid for what, and end up with a journal afterwards.

The name is Latin: *iter* (journey) + *ergo* (therefore).

I'm starting over from [my March version](https://github.com/adelynntran/itergo-march-2026). So far you can save anything you find, start a plan, let friends in with a PIN, vote and comment on ideas together, and see everything on a map.

## Run it

You need Node 22 and a Mac with Apple silicon. No Docker.

```sh
npm install
npm start
```

It opens in your browser at http://localhost:8081. The first start downloads a local database, so give it a minute.

`npm run check` runs the types, lint and tests. `npm run stop` turns the database off.

Built with Expo and Supabase. The map is [OpenFreeMap](https://openfreemap.org), with data from OpenStreetMap.
