const photo = (filename, caption) => ({
    url: `/assets/cars/photos/${filename}.webp`, caption
});
export const seedVehicleGalleries = [
    {
        brand: 'Toyota', model: 'Corolla Cross', ownerEmail: 'owner@demo.test', legacyImage: '/assets/cars/car-1.svg',
        images: [
            photo('toyota-corolla-cross-three-quarter', 'Góc chéo phía trước'),
            photo('toyota-corolla-cross-front', 'Góc chính diện'),
            photo('toyota-corolla-cross-side', 'Góc ngang thân xe')
        ]
    },
    {
        brand: 'Mazda', model: 'CX-5', ownerEmail: 'owner@demo.test', legacyImage: '/assets/cars/car-2.svg',
        images: [
            photo('mazda-cx5-front', 'Góc chính diện'),
            photo('mazda-cx5-rear', 'Góc chéo phía sau')
        ]
    },
    {
        brand: 'VinFast', model: 'VF 8', ownerEmail: 'owner2@demo.test', legacyImage: '/assets/cars/car-3.svg',
        images: [
            photo('vinfast-vf8-three-quarter', 'Góc chéo phía trước'),
            photo('vinfast-vf8-front', 'Góc chính diện'),
            photo('vinfast-vf8-rear', 'Góc chéo phía sau')
        ]
    }
];
