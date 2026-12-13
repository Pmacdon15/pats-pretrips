/*
 * The trips card: a small HTML page AI apps show in the chat when the
 * assistant calls list_trips, get_trip, start_trip or update_trip (and the
 * vehicle tools, for saved vehicles), so the driver sees their trips as
 * cards instead of JSON, with each defect open or repaired (who fixed it,
 * when, the invoice) and, for get_trip, a link to its defect photos. list_defects shows its open and repaired defects in it
 * too. It follows the MCP Apps extension
 * (io.modelcontextprotocol/ui): the tools name this resource in
 * `_meta.ui.resourceUri`, the host loads it in a sandboxed iframe and posts
 * the tool result to it. Clients without MCP Apps ignore it and read the
 * text content as before.
 *
 * The page is self-contained (no network, no scripts from elsewhere) and
 * builds every value with textContent, never innerHTML, since trip remarks
 * are free text.
 */

export const TRIPS_CARD_URI = 'ui://pats-pretrips/trips-card.html'

/** The MIME type MCP Apps hosts look for. */
export const MCP_APP_MIME_TYPE = 'text/html;profile=mcp-app'

export const SITE_URL = 'https://patspretrips.ca'

/** What a tool sets in `_meta` to show its result in the trips card. */
export const TRIPS_CARD_TOOL_META = {
	ui: { resourceUri: TRIPS_CARD_URI },
	// The key hosts read before `ui.resourceUri` was settled.
	'ui/resourceUri': TRIPS_CARD_URI,
}

export const TRIPS_CARD_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PreTrips</title>
<style>
:root {
	color-scheme: light dark;
	--bg: #ffffff;
	--card: #f7f7f8;
	--border: #e3e3e6;
	--text: #18181b;
	--muted: #63636b;
	--ok-bg: #e7f6ec;
	--ok-text: #17663a;
	--bad-bg: #fdeaea;
	--bad-text: #a32020;
	--chip-bg: #ececef;
	--accent: #1f5fbf;
}
:root[data-theme="dark"] {
	--bg: #1b1b1f;
	--card: #26262b;
	--border: #36363d;
	--text: #f1f1f3;
	--muted: #a2a2ab;
	--ok-bg: #173826;
	--ok-text: #7fdca1;
	--bad-bg: #431d1d;
	--bad-text: #ff9c9c;
	--chip-bg: #34343a;
	--accent: #7fb0ff;
}
@media (prefers-color-scheme: dark) {
	:root:not([data-theme="light"]) {
		--bg: #1b1b1f;
		--card: #26262b;
		--border: #36363d;
		--text: #f1f1f3;
		--muted: #a2a2ab;
		--ok-bg: #173826;
		--ok-text: #7fdca1;
		--bad-bg: #431d1d;
		--bad-text: #ff9c9c;
		--chip-bg: #34343a;
		--accent: #7fb0ff;
	}
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
	background: var(--bg);
	color: var(--text);
	font: 14px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
#content { padding: 12px; }
/* Only while the frame is shorter than the card (see fit()): the card
   scrolls inside itself, since some hosts neither grow the frame to the
   height asked for nor let it scroll. */
html.fit #app { max-height: 100vh; overflow-y: auto; -webkit-overflow-scrolling: touch; }
/* The page itself never scrolls in fit mode (#app does), but #sizer keeps
   the document as tall as the whole card, so a host that sizes the frame by
   measuring the page sees the full height and grows it, instead of seeing a
   card squeezed to the frame and leaving it short. */
html.fit, html.fit body { overflow: hidden; }
#sizer { position: absolute; top: 0; left: 0; width: 1px; height: 0; visibility: hidden; pointer-events: none; }
header { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
h1 { font-size: 15px; margin: 0; }
.muted { color: var(--muted); font-size: 12px; }
.list { display: grid; gap: 8px; align-content: start; }
.trip { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.title { font-weight: 600; font-size: 14px; }
.facts { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; color: var(--muted); font-size: 12px; }
.facts b { color: var(--text); font-weight: 500; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
.chip { border-radius: 999px; padding: 2px 8px; font-size: 11px; font-weight: 600; background: var(--chip-bg); }
.chip.ok { background: var(--ok-bg); color: var(--ok-text); }
.chip.bad { background: var(--bad-bg); color: var(--bad-text); }
.repairs { display: grid; gap: 6px; margin-top: 8px; }
.repair { border-left: 3px solid var(--ok-text); padding: 2px 0 2px 8px; font-size: 12px; }
.repair.open { border-left-color: var(--bad-text); }
.repair .what { font-weight: 600; }
.repair .links { display: flex; gap: 12px; margin-top: 2px; }
.photos { margin-top: 8px; }
.remarks { margin-top: 8px; font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
a { color: var(--accent); font-size: 12px; text-decoration: none; }
a:hover { text-decoration: underline; }
.trip.compact { padding: 0; }
.trip.compact > summary { list-style: none; cursor: pointer; padding: 10px 12px; display: flex; align-items: center; gap: 10px; }
.trip.compact > summary::-webkit-details-marker { display: none; }
.trip.compact > summary .sum { flex: 1; min-width: 0; }
.trip.compact > summary .sub { display: flex; align-items: center; gap: 8px; margin-top: 2px; min-width: 0; }
.trip.compact > summary .sub .muted { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.trip.compact > summary .chev { display: inline-block; color: var(--muted); transition: transform .15s; flex: none; }
.trip.compact[open] > summary .chev { transform: rotate(90deg); }
.trip.compact > .body { padding: 0 12px 10px; border-top: 1px solid var(--border); }
.pill { border-radius: 999px; padding: 1px 7px; font-size: 11px; font-weight: 600; background: var(--chip-bg); white-space: nowrap; flex: none; }
.pill.ok { background: var(--ok-bg); color: var(--ok-text); }
.pill.bad { background: var(--bad-bg); color: var(--bad-text); }
.empty { padding: 16px; text-align: center; color: var(--muted); border: 1px dashed var(--border); border-radius: 10px; }
.empty .hint { margin-top: 6px; font-size: 12px; color: var(--text); }
.empty.error { border-color: var(--bad-text); }
.empty .actions { display: flex; justify-content: center; align-items: center; gap: 14px; margin-top: 8px; }
button.retry { font: inherit; font-size: 12px; color: var(--accent); background: none; border: 1px solid var(--border); border-radius: 999px; padding: 3px 12px; cursor: pointer; }
</style>
</head>
<body>
<div id="app"><div id="content">
<header><h1 id="heading">Pat's PreTrips</h1><span class="muted" id="count"></span></header>
<div class="list" id="list"><div class="empty" id="loading">Loading trips…</div></div>
</div></div>
<div id="sizer" aria-hidden="true"></div>
<script>
(function () {
	var SITE = ${JSON.stringify(SITE_URL)};
	var nextId = 1;
	var pending = {};

	// A frame posts to the host above it. A page shown on its own (a mobile
	// app's WebView, with no parent frame) talks to the app through its
	// native bridge instead, and never posts to itself.
	var framed = window.parent && window.parent !== window;
	function send(message) {
		var msg = Object.assign({ jsonrpc: '2.0' }, message);
		if (framed) window.parent.postMessage(msg, '*');
		var bridge = window.ReactNativeWebView;
		if (bridge && typeof bridge.postMessage === 'function') {
			try { bridge.postMessage(JSON.stringify(msg)); } catch (e) {}
		}
	}
	function request(method, params) {
		var id = nextId++;
		send({ id: id, method: method, params: params || {} });
		return new Promise(function (resolve) { pending[id] = resolve; });
	}
	function notify(method, params) { send({ method: method, params: params || {} }); }

	function el(tag, className, text) {
		var node = document.createElement(tag);
		if (className) node.className = className;
		if (text != null) node.textContent = String(text);
		return node;
	}
	function fact(label, value) {
		var span = el('span', null, label + ' ');
		span.appendChild(el('b', null, value));
		return span;
	}
	function when(iso) {
		var d = new Date(iso);
		if (isNaN(d.getTime())) return '';
		return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
	}

	function tripUrl(id) {
		return SITE + '/pretrip/' + encodeURIComponent(id);
	}
	// repaired_on is a plain date (YYYY-MM-DD): read it as that day where
	// the driver is, not as midnight UTC.
	function day(ymd) {
		var parts = String(ymd || '').slice(0, 10).split('-').map(Number);
		if (parts.length !== 3 || parts.some(isNaN)) return '';
		return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
	}
	// Only links to the app itself: an https URL on the site's own origin.
	// The trailing slash pins the host, so "https://patspretrips.ca.evil.test"
	// or "https://patspretrips.ca@evil.test" never pass, and neither does
	// javascript:, data: or any other scheme.
	function isSiteUrl(url) {
		return typeof url === 'string' && url.indexOf(SITE + '/') === 0;
	}

	// Runs inside the click, so the browser still counts it as the driver's
	// own click: a window opened after waiting on the host would be blocked
	// as a popup. Order: ChatGPT's own API, then a plain new window (works
	// where the frame may open popups), then asking the host to open it.
	function openUrl(url) {
		if (!isSiteUrl(url)) return;
		if (window.openai && typeof window.openai.openExternal === 'function') {
			try { window.openai.openExternal({ href: url }); return; } catch (e) {}
		}
		var opened = null;
		try { opened = window.open(url, '_blank'); } catch (e) {}
		if (opened) {
			try { opened.opener = null; } catch (e) {}
			return;
		}
		request('ui/open-link', { url: url });
	}

	function linkTo(label, url) {
		if (!isSiteUrl(url)) return el('span', 'muted', label);
		var link = el('a', null, label);
		link.href = url;
		link.target = '_blank';
		link.rel = 'noopener noreferrer';
		link.addEventListener('click', function (e) { e.preventDefault(); openUrl(url); });
		return link;
	}

	function repairedBy(r) {
		return [r.mechanic_name, r.shop_name].filter(Boolean).join(', ') || 'Unknown';
	}

	// One repaired defect: who fixed it and when, the invoice and signature.
	function repairRow(defect, r) {
		var row = el('div', 'repair');
		row.appendChild(el('div', 'what', defect + ' · Repaired'));
		var bits = [day(r.repaired_on), 'by ' + repairedBy(r)].filter(Boolean).join(' ');
		if (r.invoice_number) bits += ' · Invoice ' + r.invoice_number;
		bits += r.signed ? ' · Signed' : ' · Not signed';
		row.appendChild(el('div', 'muted', bits));
		if (r.notes) row.appendChild(el('div', 'remarks', r.notes));
		var links = el('div', 'links');
		if (isSiteUrl(r.invoice_url)) links.appendChild(linkTo('Invoice →', r.invoice_url));
		if (isSiteUrl(r.signature_url)) links.appendChild(linkTo('Signature →', r.signature_url));
		if (links.childNodes.length) row.appendChild(links);
		return row;
	}

	function tripTitle(t) {
		return [t.make, t.model].filter(Boolean).join(' ') || 'Trip';
	}

	// With several trips, each one is a short row (truck, time, plate and
	// how many defects are still open) that opens to the full card on a tap,
	// so the list stays short enough for the chat instead of being cut off.
	function compactTrip(t) {
		var card = el('details', 'trip compact');
		var summary = el('summary');
		var sum = el('div', 'sum');
		var top = el('div', 'row');
		top.appendChild(el('span', 'title', tripTitle(t)));
		top.appendChild(el('span', 'muted', when(t.date)));
		sum.appendChild(top);
		var sub = el('div', 'sub');
		var defects = Array.isArray(t.defects) ? t.defects : [];
		var statuses = Array.isArray(t.defect_status) ? t.defect_status : [];
		var open = defects.filter(function (d) {
			return !statuses.some(function (x) {
				return x && x.status === 'repaired' && x.repair && String(x.defect).toLowerCase() === String(d).toLowerCase();
			});
		}).length;
		var pill = !defects.length ? ['ok', 'No defects']
			: open ? ['bad', open + (open === 1 ? ' defect open' : ' defects open')]
			: ['ok', 'Defects repaired'];
		sub.appendChild(el('span', 'pill ' + pill[0], pill[1]));
		if (t.truck_plate) sub.appendChild(el('span', 'muted', t.truck_plate));
		sum.appendChild(sub);
		summary.appendChild(sum);
		summary.appendChild(el('span', 'chev', '›'));
		card.appendChild(summary);
		var body = el('div', 'body');
		tripDetails(t, null, body);
		card.appendChild(body);
		card.addEventListener('toggle', function () { reportSize(); reveal(card); });
		return card;
	}

	function tripCard(t, status, photos) {
		var card = el('article', 'trip');
		var top = el('div', 'row');
		top.appendChild(el('span', 'title', tripTitle(t)));
		top.appendChild(el('span', 'muted', when(t.date)));
		card.appendChild(top);
		tripDetails(t, status, card, photos);
		return card;
	}

	// Everything on a trip below its title: plates, defects, repairs,
	// remarks and the link to the trip page.
	function tripDetails(t, status, card, photos) {

		var facts = el('div', 'facts');
		if (t.truck_plate) facts.appendChild(fact('Truck', t.truck_plate));
		if (t.trailer_plate_a) facts.appendChild(fact('Trailer A', t.trailer_plate_a));
		if (t.trailer_plate_b) facts.appendChild(fact('Trailer B', t.trailer_plate_b));
		if (t.odometer != null) facts.appendChild(fact('Odometer', Number(t.odometer).toLocaleString() + ' km'));
		if (t.carrier) facts.appendChild(fact('Carrier', t.carrier));
		if (t.inspection_address) facts.appendChild(fact('At', t.inspection_address));
		card.appendChild(facts);

		var chips = el('div', 'chips');
		var defects = Array.isArray(t.defects) ? t.defects : [];
		var statuses = Array.isArray(status) ? status : Array.isArray(t.defect_status) ? t.defect_status : [];
		var repaired = [];
		if (defects.length) defects.forEach(function (d) {
			var s = statuses.filter(function (x) { return x && String(x.defect).toLowerCase() === String(d).toLowerCase(); })[0];
			var fixed = s && s.status === 'repaired' && s.repair;
			if (fixed) repaired.push({ defect: d, repair: s.repair });
			chips.appendChild(el('span', fixed ? 'chip ok' : 'chip bad', d + (s ? (fixed ? ' · Repaired' : ' · Open') : '')));
		});
		else chips.appendChild(el('span', 'chip ok', 'No defects'));
		// Signed trips keep their details; only defects and remarks can be added.
		if (t.can_update) chips.appendChild(el('span', 'chip', t.can_edit_details === false ? 'Signed · can add defects' : 'Editable'));
		card.appendChild(chips);

		if (repaired.length) {
			var list = el('div', 'repairs');
			repaired.forEach(function (x) { list.appendChild(repairRow(x.defect, x.repair)); });
			card.appendChild(list);
		}

		if (t.remarks) card.appendChild(el('div', 'remarks', t.remarks));

		// Defect photos (get_trip): how many and what they show, linked to
		// the trip page. The images themselves stay in the app, since the
		// card has no network to load them with.
		var shots = Array.isArray(photos) ? photos.filter(isObject) : [];
		if (shots.length) {
			var tags = shots.map(function (p) { return p.defect ? String(p.defect) : 'General'; })
				.filter(function (v, i, all) { return all.indexOf(v) === i; });
			var line = el('div', 'photos');
			line.appendChild(linkTo(shots.length + ' defect photo' + (shots.length === 1 ? '' : 's') + ' · ' + tags.join(', '), tripUrl(t.trip_id) + '#photos'));
			card.appendChild(line);
		}

		var foot = el('div', 'row');
		foot.style.marginTop = '8px';
		foot.style.justifyContent = 'flex-end';
		foot.appendChild(linkTo('Open in PreTrips →', tripUrl(t.trip_id)));
		card.appendChild(foot);
	}

	// A defect from list_defects: still open, or repaired with its repair.
	function defectCard(d, repairedOne) {
		var card = el('article', 'trip');
		var top = el('div', 'row');
		top.appendChild(el('span', 'title', d.defect));
		top.appendChild(el('span', repairedOne ? 'chip ok' : 'chip bad', repairedOne ? 'Repaired' : 'Open'));
		card.appendChild(top);
		var facts = el('div', 'facts');
		var truck = [d.make, d.model].filter(Boolean).join(' ');
		if (truck) facts.appendChild(fact('Truck', truck));
		if (d.truck_plate) facts.appendChild(fact('Plate', d.truck_plate));
		if (d.trip_date) facts.appendChild(fact('Reported', when(d.trip_date)));
		card.appendChild(facts);
		if (repairedOne) {
			var list = el('div', 'repairs');
			list.appendChild(repairRow(d.defect, d));
			card.appendChild(list);
		}
		var foot = el('div', 'row');
		foot.style.marginTop = '8px';
		foot.style.justifyContent = 'flex-end';
		foot.appendChild(linkTo('Open in PreTrips →', tripUrl(d.trip_id)));
		card.appendChild(foot);
		return card;
	}

	function isObject(x) {
		return !!x && typeof x === 'object' && !Array.isArray(x);
	}
	function clear(node) {
		while (node.firstChild) node.removeChild(node.firstChild);
	}

	function renderDefects(data, list, heading, count) {
		var open = Array.isArray(data.open) ? data.open.filter(isObject) : null;
		var repaired = Array.isArray(data.repaired) ? data.repaired.filter(isObject) : null;
		heading.textContent = 'Defects & repairs';
		count.textContent = [
			open ? (data.open_count != null ? data.open_count : open.length) + ' open' : '',
			repaired ? (data.repaired_count != null ? data.repaired_count : repaired.length) + ' repaired' : '',
		].filter(Boolean).join(' · ');
		if (!(open && open.length) && !(repaired && repaired.length)) {
			list.appendChild(el('div', 'empty', open ? 'No open defects.' : 'No repairs yet.'));
			return;
		}
		(open || []).forEach(function (d) { list.appendChild(defectCard(d, false)); });
		(repaired || []).forEach(function (r) { list.appendChild(defectCard(r, true)); });
	}

	// A saved vehicle from list_vehicles or the other vehicle tools.
	function vehicleCard(v) {
		var card = el('article', 'trip');
		var top = el('div', 'row');
		var model = [v.make, v.model].filter(Boolean).join(' ');
		top.appendChild(el('span', 'title', v.name || model || 'Vehicle ' + v.vehicle_id));
		top.appendChild(el('span', 'muted', 'Vehicle #' + v.vehicle_id));
		card.appendChild(top);
		var facts = el('div', 'facts');
		if (v.name && model) facts.appendChild(fact('Truck', model));
		if (v.truck_plate) facts.appendChild(fact('Plate', v.truck_plate));
		if (v.trailer_plate_a) facts.appendChild(fact('Trailer A', v.trailer_plate_a));
		if (v.trailer_plate_b) facts.appendChild(fact('Trailer B', v.trailer_plate_b));
		if (facts.childNodes.length) card.appendChild(facts);
		var foot = el('div', 'row');
		foot.style.marginTop = '8px';
		foot.appendChild(el('span', 'muted', ''));
		foot.appendChild(linkTo('Manage vehicles →', SITE + '/vehicles'));
		card.appendChild(foot);
		return card;
	}

	function renderVehicles(data, list, heading, count) {
		var one = isObject(data.vehicle);
		var vehicles = (one ? [data.vehicle] : data.vehicles).filter(isObject);
		if (one) {
			heading.textContent = data.status === 'deleted' ? 'Vehicle deleted' : 'Vehicle #' + data.vehicle.vehicle_id;
			count.textContent = '';
		} else {
			heading.textContent = 'Saved vehicles';
			count.textContent = vehicles.length + ' vehicle' + (vehicles.length === 1 ? '' : 's');
		}
		if (!vehicles.length) {
			list.appendChild(el('div', 'empty', 'No saved vehicles yet.'));
		} else {
			vehicles.forEach(function (v) { list.appendChild(vehicleCard(v)); });
		}
	}

	// The space a trip list is for: "Personal", or the organization's name.
	function spaceName(x) {
		if (!isObject(x)) return '';
		if (x.space === 'organization') return typeof x.organization_name === 'string' ? x.organization_name : 'Organization';
		return x.space === 'personal' ? 'Personal' : '';
	}

	function emptyTrips(data) {
		var box = el('div', 'empty');
		var name = spaceName(data);
		var where = data.space === 'organization' ? ' in ' + name : data.space === 'personal' ? ' in your personal space' : '';
		box.appendChild(el('div', null, (data.when === 'past' ? 'No older trips' : 'No trips in the last 24 hours') + where + '.'));
		// Trips in the driver's other spaces (issue #92), so an empty list
		// never reads as "no trips" when they are only somewhere else.
		var elsewhere = Array.isArray(data.elsewhere) ? data.elsewhere.filter(isObject) : [];
		elsewhere.forEach(function (e) {
			var n = Number(e.count) || 0;
			box.appendChild(el('div', 'hint', n + (e.has_more ? '+' : '') + ' trip' + (n === 1 && !e.has_more ? '' : 's') + ' in ' + (spaceName(e) === 'Personal' ? 'your personal space' : spaceName(e))));
		});
		return box;
	}

	function renderTrips(data, list, heading, count) {
		var one = isObject(data.trip);
		var trips = (one ? [data.trip] : data.trips).filter(isObject);
		if (one) {
			heading.textContent = tripTitle(data.trip);
			count.textContent = '';
		} else {
			heading.textContent = data.when === 'past' ? 'Past trips' : 'Current trips';
			count.textContent = [
				trips.length + ' trip' + (trips.length === 1 ? '' : 's'),
				spaceName(data),
				data.page > 1 || data.has_more ? 'page ' + data.page + (data.has_more ? ', more available' : '') : '',
			].filter(Boolean).join(' · ');
		}
		if (!trips.length) {
			list.appendChild(emptyTrips(data));
		} else {
			trips.forEach(function (t) {
				list.appendChild(trips.length > 1 ? compactTrip(t) : tripCard(t, one ? data.defect_status : null, one ? data.photos : null));
			});
		}
	}

	// Draws a tool result. Anything that is not a trips or defects result is
	// left alone. The new card is built off-screen and swapped in whole, so
	// odd data never leaves a half-drawn card: if building it fails, the card
	// says so instead.
	// The result a host sends: structuredContent, or for hosts that pass on
	// only the text, the JSON the server also puts in the text content.
	function resultData(params) {
		if (!isObject(params)) return null;
		var result = isObject(params.result) ? params.result : params;
		if (isObject(result.structuredContent)) return result.structuredContent;
		var content = Array.isArray(result.content) ? result.content : [];
		for (var i = 0; i < content.length; i++) {
			var c = content[i];
			if (!isObject(c) || c.type !== 'text' || typeof c.text !== 'string') continue;
			try {
				var parsed = JSON.parse(c.text);
				if (isObject(parsed)) return parsed;
			} catch (e) {}
		}
		return null;
	}

	// The tool's own sentence (the first text content), to show when its
	// result is an error or has nothing the card can draw.
	function resultSummary(params) {
		if (!isObject(params)) return '';
		var result = isObject(params.result) ? params.result : params;
		var content = Array.isArray(result.content) ? result.content : [];
		for (var i = 0; i < content.length; i++) {
			var c = content[i];
			if (!isObject(c) || c.type !== 'text' || typeof c.text !== 'string') continue;
			var t = c.text.trim();
			if (!t || t.charAt(0) === '{' || t.charAt(0) === '[') continue;
			return t.length > 400 ? t.slice(0, 400) + '…' : t;
		}
		return '';
	}
	function resultIsError(params) {
		if (!isObject(params)) return false;
		var result = isObject(params.result) ? params.result : params;
		return result.isError === true;
	}

	function drawable(data) {
		return isObject(data) && (
			Array.isArray(data.open) || Array.isArray(data.repaired) ||
			Array.isArray(data.vehicles) || isObject(data.vehicle) ||
			Array.isArray(data.trips) || isObject(data.trip)
		);
	}

	// Ends the loading state with a message instead of trips: the tool
	// failed, its result has nothing to draw, or no result came (issue
	// #114). With a retry, the card asks the host for the result again.
	function showMessage(kind, text, retry) {
		var list = document.getElementById('list');
		document.getElementById('heading').textContent = "Pat's PreTrips";
		document.getElementById('count').textContent = '';
		var box = el('div', kind === 'error' ? 'empty error' : 'empty', text);
		box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
		var actions = el('div', 'actions');
		if (retry) {
			var button = el('button', 'retry', 'Try again');
			button.type = 'button';
			button.addEventListener('click', retryLoad);
			actions.appendChild(button);
		}
		actions.appendChild(linkTo('Open PreTrips →', SITE + '/'));
		box.appendChild(actions);
		clear(list);
		list.appendChild(box);
		reportSize();
	}

	// A tool result from the host. A trips, defects or vehicles result
	// draws. Anything else replaces "Loading trips…" with what the tool said
	// (its error, or that there is nothing to show), so the card never
	// stays loading once the result is in; a card already drawn is left as
	// it is.
	function onToolResult(params) {
		var data = resultData(params);
		// Errors that still carry the trip (signed_locked, too_long...)
		// draw it too; the assistant explains the error in the chat.
		if (drawable(data)) {
			render(data);
			return;
		}
		if (drawn) return;
		settled = true;
		var said = resultSummary(params);
		if (resultIsError(params)) {
			showMessage('error', said || 'Could not load your trips.', true);
		} else {
			showMessage('info', said || 'Nothing to show here.', false);
		}
	}

	function render(data) {
		if (!drawable(data)) return;
		var defects = Array.isArray(data.open) || Array.isArray(data.repaired);
		var vehicles = Array.isArray(data.vehicles) || isObject(data.vehicle);
		var list = document.getElementById('list');
		var heading = document.getElementById('heading');
		var count = document.getElementById('count');
		var built = document.createDocumentFragment();
		try {
			if (defects) renderDefects(data, built, heading, count);
			else if (vehicles && !isObject(data.trip) && !Array.isArray(data.trips)) renderVehicles(data, built, heading, count);
			else renderTrips(data, built, heading, count);
		} catch (e) {
			heading.textContent = "Pat's PreTrips";
			count.textContent = '';
			built = el('div', 'empty', 'Could not show this result.');
		}
		clear(list);
		list.appendChild(built);
		drawn = true;
		settled = true;
		reportSize();
	}
	var drawn = false;
	// True once loading has ended, with trips or with a message.
	var settled = false;

	// If no result has come after a while, say so with a retry and a link to
	// the app, rather than "Loading trips…" forever (issue #114). A result
	// that comes later still draws.
	// Tests set a shorter wait on the window before the card loads.
	var LOAD_TIMEOUT = typeof window.TRIPS_CARD_LOAD_TIMEOUT === 'number' ? window.TRIPS_CARD_LOAD_TIMEOUT : 8000;
	var loadTimer = null;
	function waitForResult() {
		if (loadTimer) clearTimeout(loadTimer);
		loadTimer = setTimeout(function () {
			loadTimer = null;
			if (settled) return;
			settled = true;
			showMessage('error', 'Your trips did not load.', true);
		}, LOAD_TIMEOUT);
	}
	waitForResult();

	function applyTheme(ctx) {
		if (isObject(ctx) && (ctx.theme === 'dark' || ctx.theme === 'light')) {
			document.documentElement.setAttribute('data-theme', ctx.theme);
		}
	}

	// The height asked for is the card's full height, measured on #content,
	// which is never clipped, and told both ways hosts listen: the MCP Apps
	// notification and ChatGPT's notifyIntrinsicHeight. Some hosts (Claude
	// on iOS among them) make the frame a little shorter than asked, keeping
	// some of it for their own padding, which left the card scrolling by a
	// few lines. So when the host has resized the frame and it is still a
	// little short, the card asks for that much more, once per gap. A frame
	// far shorter than asked means the host will not grow it: then, and
	// while waiting, the card scrolls inside itself (issue #92) rather than
	// being cut off.
	var MAX_EXTRA = 120;
	var asked = -1;
	var extra = 0;
	var lastInner = window.innerHeight;
	function fullHeight() {
		return Math.ceil(document.getElementById('content').getBoundingClientRect().height);
	}
	function fit() {
		var full = fullHeight();
		var short = window.innerHeight > 0 && window.innerHeight < full;
		document.documentElement.classList.toggle('fit', short);
		document.getElementById('sizer').style.height = short ? full + 'px' : '0';
	}
	function reportSize() {
		fit();
		var h = fullHeight() + extra;
		if (h === asked) return;
		asked = h;
		notify('ui/notifications/size-changed', { height: h });
		if (window.openai && typeof window.openai.notifyIntrinsicHeight === 'function') {
			try { window.openai.notifyIntrinsicHeight(h); } catch (e) {}
		}
	}
	function onResize() {
		var inner = window.innerHeight;
		var gap = fullHeight() - inner;
		// Only when the host just changed the frame in answer to a height the
		// card asked for, so a host that ignores it never makes the card ask
		// for more and more.
		if (inner > 0 && inner !== lastInner && asked > 0 && gap > 0 && extra + gap <= MAX_EXTRA) {
			extra += gap;
		}
		lastInner = inner;
		reportSize();
	}

	// An opened trip whose details fall below the bottom of the frame is
	// scrolled into view, so opening it visibly does something.
	function reveal(card) {
		if (card.open && typeof card.scrollIntoView === 'function') {
			card.scrollIntoView({ block: 'nearest' });
		}
	}

	// Only the frame that embeds the card speaks for the host: the host
	// itself, or the sandbox proxy frame that relays for it. A message from
	// any other window (a sibling frame, a popup, the top page reaching in
	// through window.frames) is ignored, so nothing else can draw trips in
	// the card or answer its requests. The origin is not checked: it differs
	// per AI app and is not known in advance, and the parent's page cannot
	// change while the card is in it (navigating the parent unloads the card).
	// A page with no parent frame (a mobile app's WebView) gets the app's
	// messages injected with no source window (or itself as the source);
	// those are taken only then, never in a frame.
	function fromHost(source) {
		if (framed) return source === window.parent;
		return source === null || source === window;
	}
	window.addEventListener('message', function (event) {
		if (!fromHost(event.source)) return;
		var msg = event.data;
		if (typeof msg === 'string') {
			try { msg = JSON.parse(msg); } catch (e) { return; }
		}
		if (!isObject(msg) || msg.jsonrpc !== '2.0') return;
		var hasId = typeof msg.id === 'number' || typeof msg.id === 'string';
		if (typeof msg.method !== 'string') {
			// A response: only to a request the card sent and still waits on
			// (the card numbers its requests, so the id must be that number).
			if (typeof msg.id === 'number' && Object.prototype.hasOwnProperty.call(pending, msg.id)) {
				var resolve = pending[msg.id];
				delete pending[msg.id];
				resolve(msg);
			}
			return;
		}
		var params = isObject(msg.params) ? msg.params : null;
		if (msg.method === 'ui/notifications/tool-result') {
			onToolResult(params);
		} else if (msg.method === 'ui/notifications/host-context-changed') {
			applyTheme(params);
		} else if (hasId) {
			// Requests the card has nothing for (ping, teardown) get an empty
			// result, so the host is not left waiting.
			send({ id: msg.id, result: {} });
		}
	});

	// ChatGPT's Apps SDK puts the result on window.openai instead.
	function readOpenAi() {
		if (!window.openai) return false;
		var out = window.openai.toolOutput;
		if (typeof out === 'string') {
			try { out = JSON.parse(out); } catch (e) { return false; }
		}
		if (drawable(out)) { render(out); return true; }
		// A result that is there but has nothing to draw (an error) ends
		// the loading too.
		if (isObject(out) && !drawn) {
			settled = true;
			showMessage('error', 'Could not load your trips.', true);
			return true;
		}
		return false;
	}
	readOpenAi();
	window.addEventListener('openai:set-globals', function () {
		if (!window.openai) return;
		var out = window.openai.toolOutput;
		// Other globals (theme, display mode) change too: only a new result
		// redraws, and a card already drawn keeps odd data from breaking it.
		if (out == null) return;
		if (drawn) render(out); else readOpenAi();
	});
	// Some hosts set window.openai or its toolOutput after the card has
	// loaded without sending the event: look again for a short while.
	var polls = 0;
	var poller = setInterval(function () {
		polls++;
		if (settled || polls > 40) { clearInterval(poller); return; }
		readOpenAi();
	}, 250);

	// Asks the host for the result again: the handshake once more (hosts
	// send the result after it), and ChatGPT's toolOutput read again.
	function retryLoad() {
		settled = false;
		var list = document.getElementById('list');
		clear(list);
		list.appendChild(el('div', 'empty', 'Loading trips…'));
		reportSize();
		waitForResult();
		if (readOpenAi()) return;
		initialized = false;
		handshake();
	}

	// Some hosts never answer initialize but still wait for "initialized"
	// before sending the result: after a short wait the card says it anyway.
	var initialized = false;
	function markInitialized(res) {
		if (initialized) return;
		initialized = true;
		var ctx = isObject(res) && isObject(res.result) ? res.result.hostContext : null;
		applyTheme(ctx);
		notify('ui/notifications/initialized');
		// Hosts may drop what the card sent before it was initialized (a
		// result drawn early, from window.openai), so say the height again.
		asked = -1;
		reportSize();
	}
	function handshake() {
		request('ui/initialize', {
			protocolVersion: '2026-01-26',
			appInfo: { name: 'pats-pretrips-trips-card', version: '1.0.0' },
			appCapabilities: {},
		}).then(markInitialized);
		setTimeout(function () { markInitialized(null); }, 1500);
	}
	handshake();

	if (typeof ResizeObserver !== 'undefined') {
		var sizes = new ResizeObserver(reportSize);
		sizes.observe(document.getElementById('content'));
	}
	window.addEventListener('resize', onResize);
})();
</script>
</body>
</html>
`
