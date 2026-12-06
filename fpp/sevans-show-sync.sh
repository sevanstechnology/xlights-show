#!/bin/bash
# sevans-show-sync.sh - sends this FPP's show info to sevans.io/xlights/show.
#
# Reads FPP's own local API (nothing else) and sends the website:
#   - whether the show is playing, and the song playing now
#   - tonight's schedule (from FPP's Scheduler)
#   - the songs in the scheduled playlists, in order (title/artist from the MP3 tags)
#
# FPP only calls OUT to sevans.io. Nothing on the internet can reach FPP.
#
# Install (see README.md in sevanstechnology/xlights-show):
#   1. FPP > Content Setup > File Manager > Scripts: upload this file.
#   2. Paste your key below (the copy we gave you already has it).
#   3. FPP > Content Setup > Scripts: run it once and check it says "ok".
#   4. Make it run every minute: ssh fpp@<fpp address>, run `crontab -e`, add the line
#        * * * * * /home/fpp/media/scripts/sevans-show-sync.sh >/dev/null 2>&1

SEVANS_URL="https://sevans.io/xlights/show/api/update"
SEVANS_KEY="PASTE-YOUR-KEY-HERE"

export SEVANS_URL SEVANS_KEY
exec php -d display_errors=stderr -r '
$fpp = "http://127.0.0.1/api";
function get($path) {
  global $fpp;
  $ctx = stream_context_create(["http" => ["timeout" => 5]]);
  $raw = @file_get_contents($fpp . $path, false, $ctx);
  return $raw === false ? null : json_decode($raw, true);
}
function nice($file) {                       // "Carol_of_the_Bells.mp3" -> "Carol of the Bells"
  $n = preg_replace("/\.[A-Za-z0-9]{2,4}$/", "", basename((string)$file));
  return trim(preg_replace("/[_]+/", " ", $n));
}
$metaCache = [];
function song($media) {                      // title/artist from the media file tags, else the file name
  global $metaCache;
  if ($media === "" || $media === null) return null;
  if (isset($metaCache[$media])) return $metaCache[$media];
  $m = get("/media/" . rawurlencode($media) . "/meta");
  $tags = [];
  if (is_array($m)) {
    $t = $m["format"]["tags"] ?? ($m["tags"] ?? []);
    foreach ((array)$t as $k => $v) $tags[strtolower($k)] = $v;
  }
  $s = ["title" => trim($tags["title"] ?? "") ?: nice($media), "artist" => trim($tags["artist"] ?? "")];
  return $metaCache[$media] = $s;
}
function entries($name, $depth = 0) {         // playlist entries, following sub-playlists one level
  $pl = get("/playlist/" . rawurlencode($name));
  $out = [];
  if (!is_array($pl)) return $out;
  foreach (($pl["mainPlaylist"] ?? []) as $e) {
    if (($e["type"] ?? "") === "playlist" && $depth < 1 && !empty($e["name"])) { $out = array_merge($out, entries($e["name"], $depth + 1)); continue; }
    $out[] = $e;
  }
  return $out;
}
function hasMusic($name) { foreach (entries($name) as $e) if (!empty($e["mediaName"])) return true; return false; }
$dayNames = [0=>"Sundays",1=>"Mondays",2=>"Tuesdays",3=>"Wednesdays",4=>"Thursdays",5=>"Fridays",6=>"Saturdays",7=>"Every night",8=>"Weeknights",9=>"Weekends",10=>"Mon, Wed, Fri",11=>"Tue, Thu",12=>"Sun to Thu",13=>"Fri and Sat"];
function hm($t) { return preg_match("/^(\d{1,2}):(\d{2})/", (string)$t, $m) ? sprintf("%02d:%02d", $m[1], $m[2]) : ""; }

// schedule: enabled entries that cover today
$today = date("Y-m-d");
$schedule = []; $playlists = [];
$sched = get("/schedule");
if (isset($sched["entries"])) $sched = $sched["entries"];
foreach ((array)$sched as $e) {
  if (empty($e["enabled"])) continue;
  $sd = $e["startDate"] ?? ""; $ed = $e["endDate"] ?? "";
  if (preg_match("/^\d{4}-\d{2}-\d{2}$/", $sd) && $sd !== "0000-00-00" && $today < $sd) continue;
  if (preg_match("/^\d{4}-\d{2}-\d{2}$/", $ed) && $ed !== "0000-00-00" && $today > $ed) continue;
  $name = $e["playlist"] ?? ""; if ($name === "") continue;
  $start = hm($e["startTime"] ?? ""); $end = hm($e["endTime"] ?? "");
  if (!$start || !$end) continue;            // sunset/sunrise times are left to the page settings
  $music = hasMusic($name);
  $schedule[] = ["name" => nice($name), "start" => $start, "end" => $end, "music" => $music, "days" => $dayNames[$e["day"] ?? 7] ?? ""];
  if ($music) $playlists[] = $name;
}
usort($schedule, fn($a, $b) => strcmp($a["start"], $b["start"]));
$seen = [];
$schedule = array_values(array_filter($schedule, function ($x) use (&$seen) { $k = $x["name"] . $x["start"] . $x["end"]; if (isset($seen[$k])) return false; return $seen[$k] = true; }));

// songs: every song in the scheduled music playlists, in order, once each
$songs = []; $have = [];
foreach (array_unique($playlists) as $name) {
  foreach (entries($name) as $e) {
    $media = $e["mediaName"] ?? ""; if ($media === "" || isset($have[$media])) continue;
    $have[$media] = true; $s = song($media); if ($s) $songs[] = $s;
  }
}

// now
$st = get("/fppd/status") ?: [];
$playing = ($st["status_name"] ?? "") === "playing";
$current = $st["current_song"] ?? "";
$body = [
  "on" => $playing && $current !== "",
  "playlist" => nice($st["current_playlist"]["playlist"] ?? ""),
  "nowPlaying" => ($playing && $current !== "") ? song($current) : null,
  "songs" => $songs,
  "schedule" => $schedule,
];

$ctx = stream_context_create(["http" => [
  "method" => "POST", "timeout" => 10, "ignore_errors" => true,
  "header" => "Content-Type: application/json\r\nAuthorization: Bearer " . getenv("SEVANS_KEY") . "\r\nUser-Agent: sevans-show-sync/1\r\n",
  "content" => json_encode($body),
]]);
$res = @file_get_contents(getenv("SEVANS_URL"), false, $ctx);
$code = isset($http_response_header[0]) ? $http_response_header[0] : "no response";
echo $code . "  " . ($res === false ? "" : $res) . "\n";
echo count($songs) . " songs, " . count($schedule) . " schedule blocks, " . ($body["on"] ? "playing: " . $body["nowPlaying"]["title"] : "not playing a song") . "\n";
'
