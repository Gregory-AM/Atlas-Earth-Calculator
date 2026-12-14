/**
 * A dated copy of four leaderboards, read from Atlas Earth on 2026-12-14: Global, United States,
 * Texas and Cedar Park. Shown until the live feed is connected (`VITE_LEADERBOARD_API`).
 * Other places have no copy yet and come back empty.
 * To refresh it, read the same board on app.atlasearth.com/map and replace its rows and CAPTURED_AT.
 */
import type { LeaderboardEntry, LeaderboardPage, LeaderboardPlace, LeaderboardScope } from "./types";

export const PAGE_SIZE = 25;
export const CAPTURED_AT = "2026-12-14T02:40:00Z";

/** [playerId, name, title, region, parcels] */
type Row = [string, string, string, string, number];

/** Keyed by scope and place, so the page can find the copy for the board it is showing. */
const BOARDS: Record<string, Row[]> = {
  global: [
    ["73ef8870-c74b-423a-ab88-c398cb59740a", "TheKingOfQueens", "President", "United States", 165613],
    ["3f470f34-8855-4f3c-977a-2909636129de", "SHAMEN_15", "Governor", "Pennsylvania", 131909],
    ["7948fe01-2003-40a9-8dca-8c4beb4adfe5", "Rainb0w", "Chancellor", "Deutschland", 110522],
    ["2fe827e7-492a-400d-809f-ab0d91b48c11", "Count_Maximus", "Governor", "Virginia", 107671],
    ["bbf12255-43de-4b00-a82f-345a5d6c6c5d", "snowfish", "President", "臺灣", 80172],
    ["9e9add28-1b61-4582-8d63-f57453838538", "STEALTH_G_605", "Governor", "South Dakota", 68300],
    ["54a29800-a92f-48c1-b27c-5d205caf5c66", "Pandora_Jotei", "Prime Minister", "日本", 46165],
    ["f2c25457-9ed0-46c5-8362-3e71be00ef6a", "Ryminababa", "President", "Philippines", 43319],
    ["01d457ff-32b2-454c-bc98-62a9c541962c", "Artorias2718", "Governor", "Utah", 38491],
    ["faa305b3-f6ae-45a9-b706-f0bdb5b72c4d", "_Burt_Macklin_", "President", "France", 37266],
    ["d797e564-68b2-4d31-a52b-5cc6d0c726fd", "Fragment24", "Mayor", "Farmington", 34172],
    ["32b96417-0af2-4039-ba93-6fb645f9e0f5", "Lews_Therin", "Prime Minister", "England", 33872],
    ["790dc758-8646-4987-9db2-52438baf10e1", "Chasesbank", "Mayor", "Encinitas", 29358],
    ["5264c72f-1bfd-42e1-b7e8-047812d117a9", "Openboosters", "Mayor", "Orange County", 29349],
    ["9e92fdf4-ad84-4439-b7c2-db679a706d4b", "MarkCuban", "Prime Minister", "Italia", 28551],
    ["82e8b9bc-e7e5-438c-9411-ebc95916e59a", "Bluecross", "Mayor", "Austin", 27828],
    ["bfd52dd7-8a5b-4247-971b-77e880e964bb", "_Arn964", "Prime Minister", "España", 27000],
    ["12d2bb4e-43ce-443d-a753-c7f7f3e92ab3", "azntakeover", "Governor", "California", 26736],
    ["00167f3f-003d-4955-af8c-9bd93c042643", "Belac", "Governor", "Michigan", 26388],
    ["007a7b2b-a264-4fa7-a058-3134786f14f6", "Sir_Crowley", "President", "Singapore", 25934],
    ["b4114963-18fa-4f57-bf58-713a7ec34ad6", "ASTAR0TH", "Prime Minister", "Polska", 24390],
    ["a8b672f5-eaa3-4cbd-ae7e-d8980b88509e", "NativeOkie", "Governor", "Oklahoma", 23650],
    ["380a0a87-b582-4225-bb6a-e7de5ead92e4", "Mreverything", "Prime Minister", "Sverige", 23402],
    ["6e59a438-8b47-4dab-b95a-ff2284b8381f", "BlackPaladin", "Mayor", "Hernando County", 22674],
    ["a8574982-1f1a-427b-8e0f-f71d044c00ef", "Milton0068", "Mayor", "Live Oak County", 22100],
  ],
  "country/usa": [
    ["73ef8870-c74b-423a-ab88-c398cb59740a", "TheKingOfQueens", "President", "United States", 165613],
    ["3f470f34-8855-4f3c-977a-2909636129de", "SHAMEN_15", "Governor", "Pennsylvania", 131909],
    ["2fe827e7-492a-400d-809f-ab0d91b48c11", "Count_Maximus", "Governor", "Virginia", 107671],
    ["9e9add28-1b61-4582-8d63-f57453838538", "STEALTH_G_605", "Governor", "South Dakota", 68300],
    ["bbf12255-43de-4b00-a82f-345a5d6c6c5d", "snowfish", "President", "臺灣", 51330],
    ["01d457ff-32b2-454c-bc98-62a9c541962c", "Artorias2718", "Governor", "Utah", 34395],
    ["f2c25457-9ed0-46c5-8362-3e71be00ef6a", "Ryminababa", "President", "Philippines", 33103],
    ["d797e564-68b2-4d31-a52b-5cc6d0c726fd", "Fragment24", "Mayor", "Farmington", 30478],
    ["790dc758-8646-4987-9db2-52438baf10e1", "Chasesbank", "Mayor", "Encinitas", 28830],
    ["5264c72f-1bfd-42e1-b7e8-047812d117a9", "Openboosters", "Mayor", "Orange County", 28826],
    ["82e8b9bc-e7e5-438c-9411-ebc95916e59a", "Bluecross", "Mayor", "Austin", 27828],
    ["12d2bb4e-43ce-443d-a753-c7f7f3e92ab3", "azntakeover", "Governor", "California", 26736],
    ["00167f3f-003d-4955-af8c-9bd93c042643", "Belac", "Governor", "Michigan", 26388],
    ["a8b672f5-eaa3-4cbd-ae7e-d8980b88509e", "NativeOkie", "Governor", "Oklahoma", 23650],
    ["6e59a438-8b47-4dab-b95a-ff2284b8381f", "BlackPaladin", "Mayor", "Hernando County", 22674],
    ["a8574982-1f1a-427b-8e0f-f71d044c00ef", "Milton0068", "Mayor", "Live Oak County", 21989],
    ["429ce325-7c51-424f-9ecd-1030e0d2a5eb", "S_T_O_N_E", "Governor", "Indiana", 21950],
    ["d8e9f0a3-75ff-481d-9697-c53067329f82", "LandEmporer", "Governor", "Wisconsin", 19514],
    ["28903cea-cf05-458e-8fa9-cdbfe8e7e3db", "Jax97", "Mayor", "San Francisco", 19176],
    ["380a0a87-b582-4225-bb6a-e7de5ead92e4", "Mreverything", "Prime Minister", "Sverige", 18707],
    ["709d4094-6a7f-44e5-812f-71f5387d3c78", "Gunne", "Mayor", "Porter County", 18136],
    ["18ba2ba8-3220-4815-ae4e-07c6451c755a", "SmithLakeSnake", "Governor", "Alabama", 17981],
    ["2067a24b-e321-491d-855f-59d1e3eef1de", "Benmm", "Mayor", "Tampa", 17976],
    ["5b3253d6-56bf-4761-a4a4-5cf9818d6066", "scottman", "Governor", "South Carolina", 17092],
    ["007a7b2b-a264-4fa7-a058-3134786f14f6", "Sir_Crowley", "President", "Singapore", 16997],
  ],
  "state/usa/tx": [
    ["73ef8870-c74b-423a-ab88-c398cb59740a", "TheKingOfQueens", "President", "United States", 42653],
    ["82e8b9bc-e7e5-438c-9411-ebc95916e59a", "Bluecross", "Mayor", "Austin", 27828],
    ["a8574982-1f1a-427b-8e0f-f71d044c00ef", "Milton0068", "Mayor", "Live Oak County", 21989],
    ["d797e564-68b2-4d31-a52b-5cc6d0c726fd", "Fragment24", "Mayor", "Farmington", 16835],
    ["18587c32-e884-41bc-8629-ce91c3dc3c26", "MOD8826", "Mayor", "Wise County", 8455],
    ["c9052f80-b704-465e-b326-ae5ce84bd32c", "TxGulf_Land_Hunter", "Governor", "Quintana Roo", 8006],
    ["21df02d5-4638-418d-a48f-833c77bdd4a4", "Da_Mama", "Mayor", "Houston County", 7217],
    ["85997cbd-1c43-424c-84c6-0f9709bd8466", "Factory", "Mayor", "West Lake Hills", 6864],
    ["c45de903-c1e1-4230-a824-1c41f48df219", "Reward_Ladder_Plyr", "Mayor", "Midland", 5937],
    ["7099ef30-cd14-45fa-b983-9cd90190e143", "Sabre300", "Mayor", "Fort Bend County", 5920],
    ["a66b348c-67fe-4740-ba0c-e167d8ce2caf", "The2026", "Mayor", "Holland", 5761],
    ["cd0c832f-97cb-4b85-ab0b-1c258367894b", "RiseUpShepherd", "Mayor", "Metairie", 5200],
    ["f113ee17-03d7-4ecb-a073-97b64c79377b", "Antoinopolis", "", "", 5153],
    ["24b7f489-610c-4356-8023-4b35bd900d92", "Coleman_Sweeney", "Mayor", "Hidalgo County", 4907],
    ["29afb9eb-7559-4ffd-ac1e-8a0d7942f7f7", "DREAM_LAND", "Mayor", "League City", 4904],
    ["61ee8d87-2e4f-4ec3-957e-4f4bc08fff9f", "BasicDude", "Mayor", "Clyde", 4839],
    ["9b9e9ad1-8564-4fc5-a45f-f3c3d116839e", "HeyThatsMyBike", "Mayor", "West Conshohocken", 4678],
    ["275116ab-1bff-4e9b-9fc1-030395a1247a", "MattmanXIII", "Mayor", "Forney", 4462],
    ["1e63795f-3cc0-4239-86f2-204d66036c0e", "Alycxs", "Mayor", "Montgomery County", 4209],
    ["2b341161-beca-4f38-88e8-78832f080cac", "TorVal", "Mayor", "La Huerta", 3936],
    ["8a353024-83bd-4924-86ed-15b499e22965", "HulkFajita", "Mayor", "Brazos County", 3857],
    ["da97d366-d8fa-4cbf-8cb6-b5a2237d1034", "laserblue", "Mayor", "Johnson County", 3797],
    ["84ddee95-1ad2-485e-8b43-8a231e980398", "joshuabrown", "Mayor", "Canyon", 3758],
    ["e7d70953-1835-4656-8dca-35290de3bd0d", "midnightb11", "Mayor", "Plano", 3700],
    ["22b14d6a-5acb-42dd-82f4-803499d4cf7e", "hands4", "Mayor", "Comal County", 3664],
  ],
  "city/usa/tx/cedar-park": [
    ["576d532f-0c2d-476e-a8ec-684055b6a14c", "Shapeshift3r", "Mayor", "Cedar Park", 1132],
    ["73ef8870-c74b-423a-ab88-c398cb59740a", "TheKingOfQueens", "President", "United States", 902],
    ["ab855597-a6ac-4b38-be1f-269717759bf6", "poofards", "", "", 484],
    ["9a451738-6050-401a-8de3-753e7df52bd0", "hotshotpetey", "Mayor", "Thrall", 413],
    ["04c31187-35fa-4279-83e6-404ca06f43f5", "TomsTestKitchen", "", "", 403],
    ["ce0f7fb2-e1f5-4cfd-90e2-8de7d8a1ba20", "Rule20", "Mayor", "Town of Forest", 278],
    ["1994bd98-6e97-4228-aea1-5cb18dfec987", "LemonBaker9307", "", "", 252],
    ["9b8d7b34-b30f-440c-9232-dbef6adf5bda", "Horns4lyfe", "", "", 209],
    ["22eae81b-f964-491f-a091-45a812e404d7", "Cragmaw", "", "", 206],
    ["64f8b077-1411-42c8-9de3-119270ad03f0", "PunisherTX", "Mayor", "Bertram", 206],
    ["288d0dec-2b92-415c-8afd-c55747f8c38d", "Joeloko8", "", "", 179],
    ["2f63edb9-4017-400d-b01e-3bedbeda11b1", "TheAllPapa", "", "", 169],
    ["a1c67a0f-98bd-46f3-bef1-3f2cfff812d5", "D_Hasslehoff", "Mayor", "Jonestown", 157],
    ["2c84a621-cf25-48d5-a6c0-3e968d8ec1ab", "ThaManWNoName", "", "", 155],
    ["c584213d-cd6a-4762-ae02-4417c0b01f1a", "M2EGoHero4Life", "Mayor", "Leander", 151],
    ["9d6326bf-589f-42dd-89c2-6584951e9322", "Abssydia", "", "", 133],
    ["a7f5b925-e9f9-4349-824d-48836a00f1ed", "Spagoof", "", "", 128],
    ["ba34c7dd-b1c9-4390-ac6e-55911a08ec91", "RETROMANSION", "", "", 123],
    ["d8d98943-63d6-43ac-85a3-baae1c960865", "Gaelscoil", "Mayor", "Fernandina Beach", 119],
    ["84b9140f-a25c-46eb-ae9c-f23f099bd535", "CRogets1979", "", "", 119],
    ["c97e5ad9-b36a-41ba-9601-eb3b681aa68c", "muffless", "", "", 111],
    ["4101a703-9c18-4fa4-a00a-7f1a8eebffb4", "RxTvNz", "", "", 109],
    ["c5343fe2-cd43-431e-b9cf-57f95c666b36", "SLR_KNHT", "", "", 105],
    ["b7bc2c63-128c-41d9-9c3c-ce76fbaa57cd", "Wolfgang319", "", "", 97],
    ["3785aadc-149f-4abb-a5b0-f71a86a64bc9", "SeanBean", "", "", 82],
  ],
};

/** Which copy a board reads from: the same key the capture above is filed under. */
function boardKey(scope: LeaderboardScope, place: LeaderboardPlace): string {
  if (scope === "global") return "global";
  if (scope === "country") return `country/${place.country ?? ""}`;
  if (scope === "state") return `state/${place.country ?? ""}/${place.state ?? ""}`;
  return `city/${place.country ?? ""}/${place.state ?? ""}/${place.city ?? ""}`;
}

/** One captured board, with ranks filled in across all of its pages. */
function entriesOf(rows: Row[] | undefined): LeaderboardEntry[] {
  return (rows ?? []).map(([playerId, name, title, region, parcels], i) => ({
    rank: i + 1,
    playerId,
    name,
    title: title || null,
    region: region || null,
    parcels,
    avatarUrl: `https://playerprofile.cdn.atlasearth.com/publicplayerprofiles/${playerId}.jpg`,
  }));
}

export function snapshotLeaderboard(scope: LeaderboardScope, place: LeaderboardPlace, page: number): LeaderboardPage {
  const entries = entriesOf(BOARDS[boardKey(scope, place)]);
  return {
    scope,
    place,
    page,
    pageSize: PAGE_SIZE,
    entries: entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    hasMore: page * PAGE_SIZE < entries.length,
    updatedAt: CAPTURED_AT,
    source: "snapshot",
  };
}
