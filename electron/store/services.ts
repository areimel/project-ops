// The main-only services collection; the page reaches it only through the usage:* handlers.
import { serviceSpec, type ServiceFields } from "../../shared/usage/services";
import { openCollection, type Collection } from "./collection";

export const servicesStore = (): Collection<ServiceFields> => openCollection(serviceSpec);
