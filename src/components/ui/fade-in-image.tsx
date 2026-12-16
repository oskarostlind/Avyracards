"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";

/*
 * next/image med "blur-up": bilden tonar in från oskarp till skarp när den
 * laddats, ovanpå en pulserande platshållare. Användaruppladdade bilder har
 * ingen förberäknad blurDataURL, så effekten görs med CSS i stället.
 * Platsen reserveras av förälderns mått (fill) eller width/height — ingen
 * layoutförskjutning.
 */
export function FadeInImage({ className = "", onLoad, alt, ...props }: ImageProps) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded && (
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-white/10 motion-reduce:animate-none"
        />
      )}
      <Image
        {...props}
        alt={alt}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        className={`${className} transition-[opacity,filter,transform] duration-500 ease-out motion-reduce:transition-none ${
          loaded ? "scale-100 opacity-100 blur-0" : "scale-105 opacity-0 blur-md"
        }`}
      />
    </>
  );
}
