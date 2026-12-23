export interface Sample {
  label: string;
  url: string;
}

// Sample sources for "Make your own look", bundled with the app. The images
// are the ones from the drag looks.
export const SAMPLE_CLIPS: readonly Sample[] = [
  { label: "Figure", url: "/clips/figure.mp4" },
  { label: "Dog", url: "/clips/dog.mp4" },
  { label: "Ball", url: "/clips/ball.mp4" },
];

export const SAMPLE_IMAGES: readonly Sample[] = [
  { label: "Goldfish", url: "/looks/goldfish.jpg" },
  { label: "Glider", url: "/looks/paper-glider.jpg" },
  { label: "Toy car", url: "/looks/toy-car.jpg" },
];
