/** An element that the page always has. */
export const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
