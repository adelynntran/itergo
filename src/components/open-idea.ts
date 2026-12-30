import { createContext, use } from 'react';

export const OpenIdea = createContext<(id: string) => void>(() => {});
export const useOpenIdea = () => use(OpenIdea);
