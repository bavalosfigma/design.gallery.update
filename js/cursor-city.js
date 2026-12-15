// The place list is resolved on the device. Only the resulting city is used for presence.
export function initCursorCity() {
  const host = document;
  if (!navigator.geolocation) return;
  const toggle = host.querySelector('#cursor-city-toggle');
  const status = host.querySelector('#cursor-city-status');
  toggle.parentElement.hidden = false;
  let generation = 0;
  let cityList;
  const cityUrl = new URL('../assets/cursors/cities.json', import.meta.url);
  const radians = Math.PI / 180;
  function distanceLimit(km) {
    return Math.sin(km / (2 * 6371)) ** 2;
  }
  function nearbyCity(cities, latitude, longitude) {
    const cosLatitude = Math.cos(latitude * radians);
    let nearest = '', minimum = distanceLimit(75);
    const sameLocality = distanceLimit(1.25);
    for (const [lat, lon, city] of cities) {
      if (Math.abs(lat - latitude) > .68) continue;
      const dLat = (lat - latitude) * radians, dLon = (lon - longitude) * radians;
      const distance = Math.sin(dLat / 2) ** 2 +
        cosLatitude * Math.cos(lat * radians) * Math.sin(dLon / 2) ** 2;
      // At city-centre scale prefer the main populated place to a neighbouring district.
      // The gazetteer lists the most populous places first.
      if (distance <= sameLocality) return city;
      if (distance < minimum) { minimum = distance; nearest = city; }
    }
    return nearest;
  }
  function publish(city) {
    if ((host.documentElement.dataset.cursorLocation || '') === city) return;
    if (city) host.documentElement.dataset.cursorLocation = city;
    else delete host.documentElement.dataset.cursorLocation;
    host.dispatchEvent(new CustomEvent('studio-location', {detail:city}));
  }
  async function cities() {
    if (!cityList) {
      cityList = fetch(cityUrl).then(async response => {
        if (!response.ok) throw Error('City list unavailable');
        return (await response.json()).cities;
      }).catch(error => { cityList = null; throw error; });
    }
    return cityList;
  }
  // An existing browser permission doesn't opt a visitor in.
  // Each choice lasts only for this page. Ignore late callbacks after cancellation.
  function stop(message = '') {
    generation++;
    publish('');
    toggle.setAttribute('aria-pressed', 'false');
    toggle.textContent = message ? 'City unavailable · Retry' : 'Share city on my cursor';
    status.textContent = message || 'City sharing off';
  }

  toggle.addEventListener('click', () => {
    if (toggle.getAttribute('aria-pressed') === 'true') return stop();
    const attempt = ++generation;
    toggle.setAttribute('aria-pressed', 'true');
    toggle.textContent = 'Finding city · Cancel';
    status.textContent = 'Finding city';
    function unavailable() {
      if (generation === attempt) stop('City unavailable. Check your location permission or try again.');
    }
    navigator.geolocation.getCurrentPosition(async ({coords}) => {
      try {
        const city = nearbyCity(await cities(), coords.latitude, coords.longitude);
        if (attempt !== generation) return;
        if (!city) return unavailable();
        publish(city);
        toggle.textContent = 'Stop sharing city';
        status.textContent = 'Sharing ' + city + ' on your cursor';
      } catch { unavailable(); }
    }, unavailable, {enableHighAccuracy:false, maximumAge:300000, timeout:12000});
  });
  navigator.permissions?.query({name:'geolocation'}).then(permission => {
    permission.addEventListener('change', () => {
      if (permission.state !== 'granted' && toggle.getAttribute('aria-pressed') === 'true') stop();
    });
  }).catch(() => {});
}
