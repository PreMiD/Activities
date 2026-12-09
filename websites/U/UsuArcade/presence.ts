// UsuArcade PreMiD presence
// Catálogo extraído automáticamente de las fichas de UsuArcade.
// Incluye 129 recreativas arcade, 40 juegos de ZX Spectrum y 13 mesas de Pinball.

const presence = new Presence({
  clientId: "1580050430547861637"
})

interface ArcadeFrameData {
  game?: string | null
  petaco?: string | null
}

const games: Record<string, string> = {
  canasta1986: "Canasta 86",
  eightballdeluxe1981: "Eight Ball Deluxe",
  eldorado1975: "El Dorado",
  fishtales1992: "Fish Tales",
  highspeed1986: "High Speed",
  indianajones1993: "Indiana Jones: The Pinball Adventure",
  jetspin1977: "Jet Spin",
  mississippi1973: "Mississippi",
  prospector1977: "Prospector",
  spacegambler1978: "Space Gambler",
  addamsfamily1992: "The Addams Family",
  trailer1985: "Trailer",
  underwater1976: "Underwater",
  "spinmast": "Spinmaster",
  "invaders": "Space Invaders",
  "asteroids": "Asteroids",
  "astrof": "Astro Fighter",
  "galaxian": "Galaxian",
  "cclimber": "Crazy Climber",
  "missile": "Missile Command",
  "mooncrst": "Moon Cresta",
  "pacman": "Pac-Man",
  "phoenix": "Phoenix",
  "rallyx": "Rally-X",
  "panic": "Space Panic",
  "amidar": "Amidar",
  "defender": "Defender",
  "frogger": "Frogger",
  "galaga": "Galaga",
  "scramble": "Scramble",
  "bagman": "Bagman",
  "pengo": "Pengo",
  "polepos": "Pole Position",
  "spyhunt": "Spy Hunter",
  "tapper": "Tapper",
  "trackfld": "Track & Field",
  "1942": "1942",
  "bombjack": "Bomb Jack",
  "hyperspt": "Hyper Sports",
  "kungfum": "Kung-Fu Master",
  "commando": "Commando",
  "gauntlet": "Gauntlet",
  "gng": "Ghosts ’n Goblins",
  "gberet": "Green Beret",
  "hangon": "Hang-On",
  "pbaction": "Pinball Action",
  "tehkanwc": "Tehkan World Cup",
  "yiear": "Yie Ar Kung-Fu",
  "arkanoid": "Arkanoid",
  "bublbobl": "Bubble Bobble",
  "outrun": "Out Run",
  "rygar": "Rygar",
  "sidearms": "Side Arms: Hyper Dyne",
  "sidepckt": "Side Pocket",
  "slapfight": "Slap Fight",
  "ssprint": "Super Sprint",
  "wboy": "Wonder Boy",
  "xsleena": "Xain’d Sleena",
  "1943": "1943: The Battle of Midway",
  "blktiger": "Black Tiger",
  "contra": "Contra",
  "ddragon": "Double Dragon",
  "shinobi": "Shinobi",
  "wbml": "Wonder Boy in Monster Land",
  "altbeast": "Altered Beast",
  "baddudes": "Bad Dudes vs. DragonNinja",
  "cabal": "Cabal",
  "chasehq": "Chase H.Q.",
  "ghouls": "Ghouls'n Ghosts",
  "pow": "P.O.W.: Prisoners of War",
  "robocop": "RoboCop",
  "tetris": "Tetris",
  "vigilant": "Vigilante",
  "eswat": "E-SWAT: Cyber Police",
  "ffight": "Final Fight",
  "goldnaxe": "Golden Axe",
  "loht": "Legend of Hero Tonma",
  "pang": "Pang",
  "rtype2": "R-Type II",
  "shdancer": "Shadow Dancer",
  "tmnt": "Teenage Mutant Ninja Turtles",
  "toki": "Toki",
  "1941": "1941: Counter Attack",
  "cyberlip": "Cyber-Lip",
  "hharry": "Hammerin' Harry",
  "mercs": "Mercs",
  "snowbros": "Snow Bros.: Nick & Tom",
  "spang": "Super Pang",
  "captcomm": "Captain Commando",
  "cninja": "Caveman Ninja",
  "gunforce": "Gunforce",
  "lemmings": "Lemmings",
  "socbrawl": "Soccer Brawl",
  "sf2": "Street Fighter II",
  "ssridersebd": "Sunset Riders",
  "tmnt2": "Teenage Mutant Ninja Turtles: Turtles in Time",
  "kod": "The King of Dragons",
  "simpsons": "The Simpsons",
  "3wonders": "Three Wonders",
  "tumblep": "Tumble Pop",
  "aerofgt": "Aero Fighters",
  "bbmanw": "Bomberman World",
  "hook": "Hook",
  "puyo": "Puyo Puyo",
  "squash": "Squash",
  "ssideki": "Super Sidekicks",
  "moomesa": "Wild West C.O.W.-Boys of Moo Mesa",
  "dino": "Cadillacs and Dinosaurs",
  "inthunt": "In the Hunt",
  "mk2": "Mortal Kombat II",
  "nbajam": "NBA Jam",
  "nbbatman": "Ninja Baseball Bat Man",
  "sengoku2": "Sengoku 2",
  "shadfrce": "Shadow Force",
  "shangha3": "Shanghai III",
  "punisher": "The Punisher",
  "avsp": "Alien vs. Predator",
  "dstlk": "Darkstalkers",
  "gunforc2": "GunForce 2",
  "puzzlebobble": "Puzzle Bobble",
  "snowbro2": "Snow Bros. 2: With New Elves",
  "speedspn": "Speed Spin",
  "ssideki2": "Super Sidekicks 2",
  "ssf2t": "Super Street Fighter II Turbo",
  "tophuntr": "Top Hunter: Roddy & Cathy",
  "wjammers": "Windjammers",
  "pang3": "Pang! 3",
  "wrally2": "World Rally 2: Twin Racing",
  "mslug": "Metal Slug",
  "turfmast": "Neo Turf Masters",
  "csclub": "Capcom Sports Club",
  "shocktro": "Shock Troopers",
  "kof97": "The King of Fighters '97",
  "blazstar": "Blazing Star",
  "mvsc": "Marvel vs. Capcom",
  "mslug2": "Metal Slug 2",
  "shocktr2": "Shock Troopers: 2nd Squad",
  "kof98": "The King of Fighters '98",
  "mslugx": "Metal Slug X",
  "mslug3": "Metal Slug 3",
  "mslug4": "Metal Slug 4",
  "mslug5": "Metal Slug 5",
   "antattack": "Ant Attack",
  "aticatac": "Atic Atac",
  "horace": "Horace Goes Skiing",
  "jetpac": "Jetpac",
  "lunarjetman": "Lunar Jetman",
  "manicminer": "Manic Miner",
  "maziacs": "Maziacs",
  "babaliba": "Babaliba",
  "jetsetwilly": "Jet Set Willy",
  "knightlore": "Knight Lore",
  "pyjamarama": "Pyjamarama",
  "sabrewulf": "Sabre Wulf",
  "saimazoom": "Saimazoom",
  "dynamitedan": "Dynamite Dan",
  "fairlight": "Fairlight",
  "saboteur": "Saboteur!",
  "starquake": "Starquake",
  "westbank": "West Bank",
  "batman": "Batman",
  "camelotwarriors": "Camelot Warriors",
  "cobrasarc": "Cobra's Arc",
  "glaurung": "Las Tres Luces de Glaurung",
  "phantomas": "Phantomas",
  "sirfred": "Sir Fred",
  "uridium": "Uridium",
  "dustin": "Dustin",
  "misterionilo": "El Misterio del Nilo",
  "exolon": "Exolon",
  "goody": "Goody",
  "headoverheels": "Head over Heels",
  "livingstone": "Livingstone Supongo",
  "nebulus": "Nebulus",
  "nonamed": "Nonamed",
  "wizball": "Wizball",
  "cybernoid": "Cybernoid",
  "abadia": "La Abadía del Crimen",
  "madmix": "Mad Mix Game",
  "ghoulsnghosts": "Ghouls 'n' Ghosts",
  "dizzy3": "Treasure Island Dizzy",
}

const zxGames = new Set([
  "antattack",
  "aticatac",
  "horace",
  "jetpac",
  "lunarjetman",
  "manicminer",
  "maziacs",
  "babaliba",
  "jetsetwilly",
  "knightlore",
  "pyjamarama",
  "sabrewulf",
  "saimazoom",
  "dynamitedan",
  "fairlight",
  "saboteur",
  "starquake",
  "westbank",
  "batman",
  "camelotwarriors",
  "cobrasarc",
  "glaurung",
  "phantomas",
  "sirfred",
  "uridium",
  "dustin",
  "misterionilo",
  "exolon",
  "goody",
  "headoverheels",
  "livingstone",
  "nebulus",
  "nonamed",
  "wizball",
  "cybernoid",
  "abadia",
  "madmix",
  "ghoulsnghosts",
  "dizzy3"
])
let iframeGame = ""
let iframePetaco = ""
let lastIframeUpdate = 0

presence.on("iFrameData", (data: ArcadeFrameData) => {
  iframeGame = data.game || ""
  iframePetaco = data.petaco || ""
  lastIframeUpdate = Date.now()
})

presence.on("UpdateData", async () => {

  // DETECTAR PROGRAMAR EN BASIC
  const basic = document.querySelector(
    "dialog.usu-puzzle[open].zx-basic"
  )

 if (basic) {
  presence.setActivity({
    type: 0,
    details: "Programando en BASIC",
    state: "ZX Spectrum · UsuArcade",
    largeImageKey: "https://raw.githubusercontent.com/PokeMetalero/Activities/main/websites/U/UsuArcade/assets/usu-logo.png"
  })
  return
}
  // DETECTAR PETACOS
  if (Date.now() - lastIframeUpdate < 8000 && iframePetaco) {
    presence.setActivity({
      type: 0,
      details: `Jugando a ${iframePetaco}`,
      state: "Petacos · UsuArcade",
      largeImageKey: "https://raw.githubusercontent.com/PokeMetalero/Activities/main/websites/U/UsuArcade/assets/usu-logo.png"
    })
    return
  }

  const pageUrl = new URL(document.location.href)
  const pageGame = pageUrl.searchParams.get("juego")

  // El parâmetro ?juego= de la página principal es la fuente preferida.
  // Como respaldo, usamos el código recibido desde el iframe si sigue activo.
  const gameCode = pageGame || (
    Date.now() - lastIframeUpdate < 8000 ? iframeGame : ""
  )

if (!gameCode) {
  presence.setActivity({
    type: 0,
    details: "Explorando UsuArcade",
    state: "Buscando un juego",
    largeImageKey: "https://raw.githubusercontent.com/PokeMetalero/Activities/main/websites/U/UsuArcade/assets/usu-logo.png"
  })
  return
}

  const gameName = games[gameCode] || gameCode

const gameCategory = zxGames.has(gameCode)
  ? "ZX Spectrum"
  : "Arcade"

presence.setActivity({
  type: 0,
  details: `Jugando a ${gameName}`,
  state: `${gameCategory} · UsuArcade`,
  largeImageKey: "https://raw.githubusercontent.com/PokeMetalero/Activities/main/websites/U/UsuArcade/assets/usu-logo.png"
})
})
