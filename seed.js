const fs = require('fs');

// Strict Categories so Milk never ends up in Flowers!
const categories = {
  Grocery: {
    brands: ['Tata', 'Britannia', 'Fortune', 'Aashirvaad', 'Everest', 'Haldiram', 'Maggi', 'Patanjali', 'Dabur', 'Catch', 'Daawat', 'India Gate'],
    items: ['Rice', 'Toor Dal', 'Moong Dal', 'Chana Dal', 'Atta', 'Sugar', 'Salt', 'Mustard Oil', 'Sunflower Oil', 'Ghee', 'Butter', 'Cheese', 'Noodles', 'Tea', 'Coffee', 'Biscuits', 'Namkeen', 'Garam Masala', 'Turmeric Powder', 'Almonds', 'Cashews', 'Paneer', 'Dishwash Gel', 'Detergent'],
    units: ['1kg', '500g', '250g', '5kg', '1L']
  },
  Milk: {
    brands: ['Amul', 'Gowardhan', 'Mother Dairy', 'Nandini', 'Sumul', 'Baroda Dairy'],
    items: ['Gold Full Cream Milk', 'Taaza Toned Milk', 'Cow Milk', 'Slim Milk', 'A2 Milk', 'Buffalo Milk'],
    units: ['500ml', '1L']
  },
  Flower: {
    brands: ['Fresh'],
    items: ['Red Roses', 'Yellow Marigold (Galgota)', 'Orange Marigold', 'Jasmine (Mogra)', 'Lotus', 'Orchids', 'Pooja Mix Flowers', 'Tulsi Leaves'],
    units: ['1 Bunch', '250g', '100g', '500g']
  }
};

let csvContent = "name,category,mrp,dmart_price,your_selling_price,unit,image_url\n";

// This Set ensures we NEVER create a duplicate item
const generatedNames = new Set();
let rows = 0;

const categoryNames = Object.keys(categories);

console.log("Generating smart, duplicate-free inventory...");

// Let's generate a hyper-realistic list of 2,000 completely unique items
while (rows < 2000) { 
  const category = categoryNames[Math.floor(Math.random() * categoryNames.length)];
  const brand = categories[category].brands[Math.floor(Math.random() * categories[category].brands.length)];
  const item = categories[category].items[Math.floor(Math.random() * categories[category].items.length)];
  const unit = categories[category].units[Math.floor(Math.random() * categories[category].units.length)];

  // Attaching the unit to the name ensures "Tata Salt (1kg)" is treated differently than "Tata Salt (500g)"
  const name = `${brand} ${item} (${unit})`; 

  // If this exact name DOES NOT exist yet, add it to our list
  if (!generatedNames.has(name)) {
    generatedNames.add(name);
    
    const mrp = Math.floor(Math.random() * 400) + 30; 
    const dmart_price = Math.floor(mrp * (Math.random() * (0.95 - 0.75) + 0.75)); 
    const your_selling_price = Math.floor(dmart_price * 1.08); 
    
    // Create a matching image placeholder text
    const safeImageName = `${brand}+${item}`.replace(/\s+/g, '+');
    const image_url = `https://placehold.co/400x400/e2e8f0/64748b?text=${safeImageName}`;

    csvContent += `"${name}","${category}",${mrp},${dmart_price},${your_selling_price},"${unit}","${image_url}"\n`;
    rows++;
  }
}

// Save the new clean file
fs.writeFileSync('clean_inventory.csv', csvContent);
console.log(`Success! Created clean_inventory.csv with ${rows} unique, perfectly categorized items.`);