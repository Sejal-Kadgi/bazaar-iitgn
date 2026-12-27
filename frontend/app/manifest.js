// Lets people add the site to their phone's home screen
export default function manifest() {
  return {
    name: "Bazaar@IITGN",
    short_name: "Bazaar",
    description: "Buy and sell second-hand items at IIT Gandhinagar.",
    start_url: "/home",
    display: "standalone",
    background_color: "#f1f5f2",
    theme_color: "#0e6245",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
