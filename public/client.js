// how to gen columns:
// https://github.com/kleutzinger/age-of-actors-dokku-node/blob/7e4fb38742487325765c94924ca2b33f5aeb897a/static/tablemaker.js#L6
function genColumns() {
  return [
    {
      title: "title",
      field: "title",
      formatter: "textarea",
      cssClass: "titletext",
    },
    { title: "year", field: "year" },
    { title: "runtime", field: "runtime" },
    // { title: "torrents", field: "torrents" },
    { title: "initiate download", field: "download", formatter: "html" },
    {
      title: "image",
      field: "image",
      formatter: "image",
      formatterParams: {
        height: "100px",
      },
    },
    { field: "info", title: "info", formatter: "html" },
  ];
}
function makeTable(data, placeholder) {
  let table = new Tabulator("#example-table", {
    data: data, //assign data to table
    placeholder: placeholder,
    layout: "fitDataFill",
    columns: genColumns(),
    responsiveLayout: "collapse", // collapse columns that no longer fit on the table into a list under the row
    layoutColumnsOnNewData: true,
    // layout: "fitData",
  });

  return table;
}

function autosubmit(t_url, hash, quality, type, movieTitle, movieUrl) {
  // populate and submit the post request form at the top of the page
  movieTitle = decodeURIComponent(movieTitle);
  movieUrl = decodeURIComponent(movieUrl);
  document.getElementById("magnet").value = t_url;

  // Helper function to create or update hidden input
  function setHiddenInput(id, name, value) {
    let input = document.getElementById(id);
    if (!input) {
      input = document.createElement("input");
      input.type = "hidden";
      input.id = id;
      input.name = name;
      document.getElementById("main-form").appendChild(input);
    }
    input.value = value || "";
  }

  // Set all hidden fields
  setHiddenInput("hash", "hash", hash);
  setHiddenInput("quality", "quality", quality);
  setHiddenInput("type", "type", type);
  setHiddenInput("movieTitle", "movieTitle", movieTitle);
  setHiddenInput("movieUrl", "movieUrl", movieUrl);

  let submit_button = document.querySelector("#submit");
  submit_button.click();
}

function torrent_to_button_html(torrent, movieTitle, movieUrl) {
  // turn a torrent dict into a download button in the table
  const { quality, type, url, hash, size } = torrent;
  const safeTitle = encodeURIComponent(movieTitle);
  const safeMovieUrl = encodeURIComponent(movieUrl);
  return `<button onClick ="autosubmit('${url}', '${hash}', '${quality}', '${type}', '${safeTitle}', '${safeMovieUrl}')">${[quality, type, size].join(
    "<br>",
  )}</button>`;
}

function transform_api_response(api_json) {
  // take the api response (list of movies) and turn it into
  // data that the table can understand nicely
  let movies = api_json.data.movies;
  console.log(api_json);
  if (!movies) {
    return [];
  }
  const isHD = (t) =>
    t["quality"].includes("720") || t["quality"].includes("1080");
  const gen_info = (m) => {
    let source = `<a href="${m.url}">source (yts)</a>`;
    let imdb = `<a href="https://www.imdb.com/title/${m.imdb_code}/">IMDB (${m.rating})</a>`;
    let lbox = `<a href="https://letterboxd.com/imdb/${m.imdb_code}"/>Letterboxd</a>`;

    let runtime = `<span>${m.runtime} minutes</span>`;
    return [runtime, imdb, lbox, source].join("<br>");
  };
  let trimmed = movies.map((m) => {
    let torrents = m.torrents;
    return {
      title: m.title,
      torrents: torrents,
      year: m.year,
      runtime: m.runtime,
      download: torrents.map(t => torrent_to_button_html(t, m.title, m.url)).join(" "),
      image: `/tmdb-poster?imdb_id=${m.imdb_code}`,
      info: gen_info(m),
    };
  });

  return trimmed;
}

async function get_disk_space_from_server() {
  try {
    const endpoint = new URL("/diskspace", window.location.href).href;
    const response = await fetch(endpoint);
    const json = await response.json();
    return json;
  } catch (error) {
    console.error(error);
    return null;
  }
}

async function write_rutorrent_url_to_ui() {
  const endpoint = new URL("/rutorrent-url", window.location.href).href;
  // fetch endpoint with get request
  let response = await fetch(endpoint);
  let json = await response.json();
  const url = json.url;
  let rutorrent_url_div = document.getElementById("rutorrent-url");
  rutorrent_url_div.innerHTML = `<a href="${url}">rutorrent url</a>`;
}

function set_disk_space_in_ui(json) {
  if (!json) {
    return;
  }
  function formatBytes(a, b = 2) {
    if (!+a) return "0 Bytes";
    const c = 0 > b ? 0 : b,
      d = Math.floor(Math.log(a) / Math.log(1024));
    return `${parseFloat((a / Math.pow(1024, d)).toFixed(c))} ${
      ["Bytes", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB", "ZiB", "YiB"][d]
    }`;
  }
  const { total, free } = json;
  //  add a div to the page with the free space
  let free_space_span = document.getElementById("free-space");
  const ratio = `${formatBytes(free)} / ${formatBytes(total)}`;
  const percent_full = ((total - free) / total) * 100;
  const percent_full_text = `${percent_full.toFixed(1)}% full`;
  free_space_span.innerHTML = `${ratio} (${percent_full_text})`;
}

async function search() {
  // search for a movie and write to the table
  let search_query = document.getElementById("search-box").value;
  // return a random page of the results
  let is_rand = search_query === "";

  let api_movie_list = await search_yts(fetch, search_query, is_rand);
  let table = makeTable(
    transform_api_response(api_movie_list),
    no_results_placeholder(search_query),
  );
}

function no_results_placeholder(query) {
  // shown in place of the table rows when yts has nothing for the query
  const wrap = document.createElement("div");
  wrap.style.cssText = "padding:20px;text-align:center;";
  const msg = document.createElement("p");
  msg.textContent = query
    ? `No yts results for "${query}". Search the torrent aggregator instead?`
    : "No yts results.";
  wrap.appendChild(msg);
  if (query) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = query.trim();
    input.size = 40;
    const btn = document.createElement("button");
    btn.className = "blue-text";
    btn.textContent = "Search aggregator";
    btn.onclick = () => search_aggregator_for(input.value, btn);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") btn.click();
    });
    wrap.append(input, " ", btn);
    resolve_aggregator_query(query, input);
  }
  return wrap;
}

async function resolve_aggregator_query(query, input) {
  // snowfl searches by name, so resolve imdb ids to "Title Year" up front
  const imdb_id = query.trim();
  if (!/^tt\d+$/i.test(imdb_id)) return;
  input.placeholder = `looking up ${imdb_id}...`;
  input.value = "";
  try {
    const resp = await fetch(
      `/tmdb-title?imdb_id=${encodeURIComponent(imdb_id)}`,
    );
    // don't clobber anything the user typed while we were waiting
    if (!input.value) {
      input.value = resp.ok ? (await resp.json()).query : imdb_id;
    }
  } catch (e) {
    console.error(e);
    if (!input.value) input.value = imdb_id;
  }
}

function search_aggregator_for(query, btn) {
  query = query.trim();
  if (!query) return;
  if (btn) btn.textContent = `Searching for "${query}"...`;
  document.getElementById("snowfl-query").value = query;
  document.getElementById("snowfl-form").requestSubmit();
  document
    .getElementById("snowfl-form")
    .scrollIntoView({ behavior: "smooth", block: "start" });
}

document.addEventListener("DOMContentLoaded", async function (event) {
  // check if param of ?yts-search=... exists and pre-fill the value
  const url = new URL(window.location.href);
  const search_param = url.searchParams.get("yts-search");
  if (search_param) {
    document.getElementById("search-box").value = search_param;
    // scroll into view
    document.getElementById("search-box").scrollIntoView();
  }
  search();
  // persist label from <select> in localstorage
  let cached_label = localStorage.getItem("label");
  if (cached_label) {
    document.getElementById("label").value = cached_label;
  }

  // set label when the label input changes
  document.getElementById("label").addEventListener("change", (e) => {
    localStorage.setItem("label", e.target.value);
  });

  let hash = window.location.hash;
  if (hash) {
    // set label to whatever the hash is
    // i.e. "kevin"
    document.getElementById("label").value = hash.replace("#", "");
  }
  try {
    await write_rutorrent_url_to_ui();
  } catch (e) {
    console.error(e);
  }
  set_disk_space_in_ui(await get_disk_space_from_server());
});

function showScrollToProgressToast() {
  let toast = document.getElementById("progress-toast");
  if (!toast) {
    toast = document.createElement("button");
    toast.id = "progress-toast";
    toast.style.cssText =
      "position:fixed;bottom:20px;right:20px;background:#222;color:#fff;padding:12px 16px;border-radius:8px;border:none;box-shadow:0 2px 8px rgba(0,0,0,0.3);z-index:1000;cursor:pointer;font-size:14px;";
    toast.onclick = function () {
      document
        .getElementById("dl-status")
        .scrollIntoView({ behavior: "smooth", block: "center" });
      toast.remove();
    };
    document.body.appendChild(toast);
  }
  toast.textContent = "Download started - click to see progress ↑";
  clearTimeout(toast._hideTimer);
  toast._hideTimer = setTimeout(() => toast.remove(), 8000);
}

document.body.addEventListener("htmx:afterRequest", function (evt) {
  const targetError = evt.target.attributes.getNamedItem("hx-target-error");
  if (evt.detail.failed && targetError) {
    document.getElementById(targetError.value).style.display = "inline";
  }
  if (evt.target.id === "main-form" && evt.detail.successful) {
    showScrollToProgressToast();
  }
});
document.body.addEventListener("htmx:beforeRequest", function (evt) {
  const targetError = evt.target.attributes.getNamedItem("hx-target-error");
  if (targetError) {
    document.getElementById(targetError.value).style.display = "none";
  }
});
