import "./style.css";
import { mount } from "./app.ts";

const root = document.querySelector("#app");
if (!(root instanceof HTMLElement)) {
  throw new Error("App root is missing");
}
mount(root);
