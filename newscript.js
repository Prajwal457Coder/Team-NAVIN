// Elements
const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");
const detailsBox = document.getElementById("detailsBox");
const treeBox = document.getElementById("treeBox");

// Event handlers
searchBtn.addEventListener("click", () => startSearch());
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") startSearch();
});

// Start search
async function startSearch() {
  const topic = searchInput.value.trim();
  if (!topic) return;

  detailsBox.innerHTML = "<h2>Loading...</h2>";
  treeBox.innerHTML = "";

  try {
    const node = await buildConceptTree(topic);
    renderTree(node);
    showDetails(node);
  } catch (err) {
    console.error(err);
    detailsBox.innerHTML = "<h2>Error</h2><p>Could not fetch data.</p>";
  }
}

// Fetch summary + related pages from Wikipedia
async function fetchWikiData(title) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    titles: title,
    inprop: "url",
  });

  const res = await fetch(url);
  const data = await res.json();
  const pages = Object.values(data.query.pages);
  if (!pages || pages.length === 0) throw new Error("No page found");
  const page = pages[0];
  return { title: page.title, extract: page.extract, fullurl: page.fullurl };
}

async function fetchRelatedTitles(title) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    format: "json",
    origin: "*",
    generator: "links",
    titles: title,
    gpllimit: "10",
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    inprop: "url",
  });

  const res = await fetch(url);
  const data = await res.json();
  if (!data.query || !data.query.pages) return [];
  return Object.values(data.query.pages);
}

async function buildConceptTree(topic) {
  const rootData = await fetchWikiData(topic);
  const related = await fetchRelatedTitles(rootData.title);

  const children = await Promise.all(related.map(async (r) => {
    const brief = { title: r.title, extract: r.extract, fullurl: r.fullurl };
    return brief;
  }));

  return {
    title: rootData.title,
    extract: rootData.extract,
    fullurl: rootData.fullurl,
    children: children.map(c => ({
      title: c.title,
      extract: c.extract,
      fullurl: c.fullurl,
    }))
  };
}

// Show details in left panel
function showDetails(node) {
  const html = `
    <h2 class="detail-title">${node.title}</h2>
    <p class="detail-extract">${node.extract || "No description available."}</p>
    <a class="detail-link" href="${node.fullurl}" target="_blank">Read full article</a>
  `;
  detailsBox.innerHTML = html;
}

// Render an interactive tree with D3
function renderTree(rootNode) {
  treeBox.innerHTML = "";
  const width = treeBox.clientWidth;
  const height = treeBox.clientHeight;

  const svg = d3.select(treeBox)
    .append("svg")
    .attr("width", width)
    .attr("height", height);

  const g = svg.append("g").attr("transform", "translate(20,20)");

  const root = d3.hierarchy(rootNode, d => d.children);
  root.x0 = height / 2;
  root.y0 = 0;

  const treeLayout = d3.tree().size([height - 40, width - 120]);

  function update(source) {
    const treeData = treeLayout(root);
    const nodes = treeData.descendants();
    const links = treeData.links();

    nodes.forEach(d => d.y = d.depth * 180);

    // Links
    const link = g.selectAll(".link-line")
      .data(links, d => d.target.data.title);

    link.enter()
      .append("path")
      .attr("class", "link-line")
      .attr("d", d => {
        const { x: sx, y: sy } = { x: source.x0, y: source.y0 };
        return `M${sy},${sx}C${sy + 50},${sx} ${sy + 50},${d.target.x} ${d.target.y},${d.target.x}`;
      });

    link
      .transition()
      .duration(300)
      .attr("d", d => {
        return `M${d.source.y},${d.source.x}C${d.source.y + 50},${d.source.x} ${d.target.y - 50},${d.target.x} ${d.target.y},${d.target.x}`;
      });

    link.exit().remove();

    // Nodes
    const node = g.selectAll(".node")
      .data(nodes, d => d.data.title);

    const nodeEnter = node.enter()
      .append("g")
      .attr("class", "node")
      .attr("transform", d => `translate(${source.y0},${source.x0})`)
      .on("click", (_, d) => {
        showDetails(d.data);
      });

    nodeEnter.append("circle")
      .attr("class", "node-circle")
      .attr("r", 1e-6);

    nodeEnter.append("text")
      .attr("class", "node-label")
      .attr("dy", 4)
      .attr("text-anchor", "middle")
      .style("opacity", 0)
      .text(d => d.data.title);

    const nodeUpdate = nodeEnter.merge(node);

    nodeUpdate.transition()
      .duration(300)
      .attr("transform", d => `translate(${d.y},${d.x})`);

    nodeUpdate.select("circle")
      .transition()
      .duration(300)
      .attr("r", 20);

    nodeUpdate.select("text")
      .transition()
      .duration(300)
      .style("opacity", 1);

    node.exit().transition()
      .duration(300)
      .attr("transform", d => `translate(${source.y},${source.x})`)
      .remove();

    nodes.forEach(d => {
      d.x0 = d.x;
      d.y0 = d.y;
    });
  }

  update(root);
}
