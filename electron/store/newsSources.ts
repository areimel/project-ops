// The main-only news sources collection; the page reaches it only through the news:* handlers.
import { newsSourceSpec, type NewsSourceFields } from "../../shared/news/sources";
import { openCollection, type Collection } from "./collection";

export const newsSourcesStore = (): Collection<NewsSourceFields> => openCollection(newsSourceSpec);
