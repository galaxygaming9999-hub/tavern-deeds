// Realm v4 took in the v2 village from a snapshot at block 1678014 (see
// migration/ at the repo root). Lots moved; v2's lifetime counters, activity
// and earnings did not, because a realm cannot read them back once sealed.
// The app adds them back for world 1 so the village keeps its history.
// Generated from migration/snapshot.json.

export const LEGACY = {
  from: 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v2',
  into: 'gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/tavern/v4',
  world: 1,
  height: 1678014,
  txCount: 438,
  totalTax: 674186,
  totalFees: 34000000,
  totalVolume: 64000000,
  totalSales: 6,
  totalTends: 383,
  // Tends on the moved lots, which v4 already counts.
  importedTends: 382,
  importedTendsBy: {
    "g1n52p622u7y0287q6lszrlh04efumxt6uk5txcd": 244,
    "g1tff2am3sckdj5gfaqr62vu2kcwd009whh4wgen": 2,
    "g1vwrd6q4twpa9j3ssaahk8yuvqmpmzgjvg35yug": 78,
    "g17c6e8ptrp2dknjeuu3f90jenr8f0f8s5s7nydc": 0,
    "g1xvmyav7xya0ua9dy5yf3s6sv79rwr6h5p439fh": 36,
    "g1ptdgdqwu0urt2lztp25vj8z23zslrv8c9svce2": 19,
    "g1cfqr97pmau8wxfldlfvky6u4tfe4xwhxky2ylq": 1,
    "g1h2yaphewftrzalz3vrktra6x6xgau8qhmv7qts": 0,
    "g1j2xrvg420yk7s644lvyq6mqajjf0xnjg5a74dq": 2,
  } as Record<string, number>,
  activity: [
    "💰 g1n52p6…txcd bought (9,6) from g1tff2a…wgen for 5 GNOT",
    "💰 g1n52p6…txcd bought (3,10) from g1xvmya…39fh for 5 GNOT",
    "🏷 g1j2xrv…74dq repriced (6,11): 5 GNOT → 10 GNOT",
    "🌱 g1j2xrv…74dq claimed (6,11) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (6,10) and priced it at 5 GNOT",
    "💰 g1tff2a…wgen bought (4,9) from g17c6e8…nydc for 5 GNOT",
    "💰 g1tff2a…wgen bought (5,10) from g1h2yap…7qts for 5 GNOT",
    "🌱 g1tff2a…wgen claimed (6,1) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (11,2) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (9,1) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (6,5) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (11,6) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (10,4) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (9,6) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (8,9) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (10,10) and priced it at 5 GNOT",
    "🌱 g1tff2a…wgen claimed (10,9) and priced it at 5 GNOT",
    "💰 g1n52p6…txcd bought (5,9) from g17c6e8…nydc for 5 GNOT",
    "🌱 g1n52p6…txcd claimed (5,8) and priced it at 5 GNOT",
    "🌱 g1cfqr9…2ylq claimed (1,11) and priced it at 1 GNOT",
  ],
}
