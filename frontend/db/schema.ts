import {sqliteTable,text,integer,primaryKey} from 'drizzle-orm/sqlite-core';
export const member=sqliteTable('member',{id:text('member_id').primaryKey(),name:text('member_name').notNull(),email:text('email'),phone:text('phone'),joined:text('joined_at').notNull()});
export const inventory=sqliteTable('mealprep_inventory',{id:text('inventory_id').primaryKey(),memberId:text('member_id').notNull(),recipeId:integer('recipe_id'),foodName:text('food_name').notNull(),madeDate:text('made_date').notNull(),initial:integer('initial_quantity').notNull(),remaining:integer('remaining_quantity').notNull(),createdAt:text('created_at').notNull()});
export const favorite=sqliteTable('favorite',{memberId:text('member_id').notNull(),recipeId:integer('recipe_id').notNull(),createdAt:text('created_at').notNull()},t=>[primaryKey({columns:[t.memberId,t.recipeId]})]);
export const post=sqliteTable('community',{id:text('post_id').primaryKey(),memberId:text('member_id').notNull(),author:text('author').notNull(),title:text('title').notNull(),content:text('content').notNull(),category:text('category').notNull(),photo:text('photo_id'),createdAt:text('created_at').notNull()});
export const comment=sqliteTable('community_comment',{id:text('comment_id').primaryKey(),postId:text('post_id').notNull(),memberId:text('member_id').notNull(),author:text('author').notNull(),content:text('content').notNull(),createdAt:text('created_at').notNull()});
export const like=sqliteTable('community_like',{memberId:text('member_id').notNull(),postId:text('post_id').notNull()},t=>[primaryKey({columns:[t.memberId,t.postId]})]);
export const attachment=sqliteTable('community_attachment',{id:text('attachment_id').primaryKey(),memberId:text('member_id').notNull(),fileName:text('file_name').notNull(),createdAt:text('created_at').notNull()});

export const hidden_recipe=sqliteTable('hidden_recipe',{memberId:text('member_id').notNull(),recipeId:integer('recipe_id').notNull(),createdAt:text('created_at').notNull()},t=>[primaryKey({columns:[t.memberId,t.recipeId]})]);

export const cooked_recipe=sqliteTable('cooked_recipe',{memberId:text('member_id').notNull(),recipeId:integer('recipe_id').notNull(),createdAt:text('created_at').notNull()},t=>[primaryKey({columns:[t.memberId,t.recipeId]})]);

export const pantryItem=sqliteTable('pantry_item',{
  id:text('item_id').notNull(),memberId:text('member_id').notNull(),
  name:text('name').notNull(),quantity:integer('quantity').notNull(),unit:text('unit').notNull(),
  category:text('category').notNull(),location:text('location').notNull(),
  purchasedAt:text('purchased_at').notNull(),source:text('source').notNull(),
  receiptCode:text('receipt_code'),createdAt:text('created_at').notNull()
},t=>[primaryKey({columns:[t.memberId,t.id]})]);

export const communityView=sqliteTable('community_view',{postId:text('post_id').notNull(),memberId:text('member_id').notNull(),createdAt:text('created_at').notNull()},t=>[primaryKey({columns:[t.postId,t.memberId]})]);
